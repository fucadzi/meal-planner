"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { loadPantry } from "@/lib/pantry/load";
import { purchasesFromChecks } from "@/lib/pantry/purchases";
import { toPantryStock } from "@/lib/pantry/stock";
import { weightsFromVariety } from "@/lib/planner";
import { loadPlannerData } from "@/lib/plans/load";
import { rowToEntry } from "@/lib/plans/mapping";
import { parseSettings } from "@/lib/plans/schemas";
import { aggregate } from "@/lib/shopping";
import type { ActionResult } from "@/lib/schemas";

const ownsPlan = async (planId: string): Promise<{ supabase: Awaited<ReturnType<typeof requireUser>>["supabase"] } | null> => {
  const { supabase, user } = await requireUser();
  const { data } = await supabase
    .from("meal_plans")
    .select("id")
    .eq("id", planId)
    .eq("user_id", user.id)
    .maybeSingle();
  return data ? { supabase } : null;
};

const checkInput = z.object({
  planId: z.uuid(),
  ingredientId: z.uuid(),
  checked: z.boolean().optional(),
  checkedPackages: z.number().min(0).nullable().optional(),
  haveAtHome: z.boolean().optional(),
});

/** Upserts only the fields that were provided. */
export async function setCheck(input: unknown): Promise<ActionResult> {
  const parsed = checkInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const v = parsed.data;
  const ctx = await ownsPlan(v.planId);
  if (!ctx) return { ok: false, error: "notFound" };

  const { error } = await ctx.supabase.from("shopping_list_checks").upsert(
    {
      plan_id: v.planId,
      ingredient_id: v.ingredientId,
      ...(v.checked !== undefined ? { checked: v.checked } : {}),
      ...(v.checkedPackages !== undefined ? { checked_packages: v.checkedPackages } : {}),
      ...(v.haveAtHome !== undefined ? { have_at_home: v.haveAtHome } : {}),
    },
    { onConflict: "plan_id,ingredient_id" },
  );
  return error ? { ok: false, error: "generic" } : { ok: true, data: undefined };
}

const addExtraInput = z.object({
  planId: z.uuid(),
  label: z.string().trim().min(1).max(100),
  quantity: z.number().positive().nullable(),
  unit: z.string().trim().max(20).nullable(),
});

export async function addExtra(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = addExtraInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const v = parsed.data;
  const ctx = await ownsPlan(v.planId);
  if (!ctx) return { ok: false, error: "notFound" };
  const { data, error } = await ctx.supabase
    .from("shopping_list_extras")
    .insert({ plan_id: v.planId, label: v.label, quantity: v.quantity, unit: v.unit || null })
    .select("id")
    .single();
  if (error) return { ok: false, error: "generic" };
  return { ok: true, data: { id: data.id } };
}

const extraRef = z.object({ planId: z.uuid(), id: z.uuid() });

/**
 * "Pabeigt iepirkšanos": ticked items go to the pantry (merged into an unopened, non-expiring
 * row of the same ingredient when there is one), and their ticks are cleared.
 */
export async function finishShopping(input: unknown): Promise<ActionResult<{ added: number }>> {
  const parsed = z.object({ planId: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const planId = parsed.data.planId;
  const { supabase, user } = await requireUser();

  const [planRes, checksRes, data, pantryRows] = await Promise.all([
    supabase
      .from("meal_plans")
      .select("id, days, persons, start_date, settings, meal_plan_entries(*)")
      .eq("id", planId)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase.from("shopping_list_checks").select("*").eq("plan_id", planId),
    loadPlannerData(supabase, user.id),
    loadPantry(supabase, user.id),
  ]);
  const plan = planRes.data;
  if (planRes.error || !plan) return { ok: false, error: "notFound" };
  if (checksRes.error) return { ok: false, error: "generic" };

  const ingredients = new Map(data.ingredients.map((i) => [i.id, i]));
  const items = aggregate({
    days: plan.days,
    persons: plan.persons,
    entries: plan.meal_plan_entries.map(rowToEntry),
    recipes: new Map(data.recipes.map((r) => [r.id, r])),
    ingredients,
    meta: new Map(Object.entries(data.meta)),
    pantry: toPantryStock(pantryRows, ingredients, plan.start_date),
    weights: weightsFromVariety(parseSettings(plan.settings).variety),
  });
  const checks = checksRes.data.map((c) => ({
    ingredientId: c.ingredient_id,
    checked: c.checked,
    checkedPackages: c.checked_packages,
    haveAtHome: c.have_at_home,
  }));
  const purchases = purchasesFromChecks(items, checks, ingredients);

  for (const p of purchases) {
    const existing = pantryRows.find((r) => r.ingredientId === p.ingredientId && !r.isOpened && r.expiresOn === null);
    const { error } = existing
      ? await supabase
          .from("pantry_items")
          .update({ quantity: existing.quantity + p.quantity, updated_at: new Date().toISOString() })
          .eq("id", existing.id)
          .eq("user_id", user.id)
      : await supabase
          .from("pantry_items")
          .insert({ user_id: user.id, ingredient_id: p.ingredientId, quantity: p.quantity });
    if (error) return { ok: false, error: "generic" };
  }

  if (purchases.length > 0) {
    const { error } = await supabase
      .from("shopping_list_checks")
      .delete()
      .eq("plan_id", planId)
      .in("ingredient_id", purchases.map((p) => p.ingredientId));
    if (error) return { ok: false, error: "generic" };
  }

  revalidatePath("/pantry");
  return { ok: true, data: { added: purchases.length } };
}

export async function setExtraChecked(input: unknown, checked: boolean): Promise<ActionResult> {
  const parsed = extraRef.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const ctx = await ownsPlan(parsed.data.planId);
  if (!ctx) return { ok: false, error: "notFound" };
  const { error } = await ctx.supabase
    .from("shopping_list_extras")
    .update({ checked })
    .eq("id", parsed.data.id)
    .eq("plan_id", parsed.data.planId);
  return error ? { ok: false, error: "generic" } : { ok: true, data: undefined };
}

export async function removeExtra(input: unknown): Promise<ActionResult> {
  const parsed = extraRef.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const ctx = await ownsPlan(parsed.data.planId);
  if (!ctx) return { ok: false, error: "notFound" };
  const { error } = await ctx.supabase
    .from("shopping_list_extras")
    .delete()
    .eq("id", parsed.data.id)
    .eq("plan_id", parsed.data.planId);
  return error ? { ok: false, error: "generic" } : { ok: true, data: undefined };
}
