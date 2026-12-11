"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth";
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
