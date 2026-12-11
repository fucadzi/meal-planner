"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { entryToRow } from "@/lib/plans/mapping";
import { z } from "zod";
import { planName, savePlanInput } from "@/lib/plans/schemas";
import type { ActionResult } from "@/lib/schemas";

export async function renamePlan(planId: string, name: string): Promise<ActionResult> {
  const parsed = z.object({ id: z.uuid(), name: planName }).safeParse({ id: planId, name });
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("meal_plans")
    .update({ name: parsed.data.name })
    .eq("id", parsed.data.id)
    .eq("user_id", user.id)
    .select("id");
  if (error || !data || data.length === 0) return { ok: false, error: "notFound" };
  revalidatePath("/plans");
  return { ok: true, data: undefined };
}

/**
 * Persists the editor state: plan-level fields, an upsert of all entries,
 * then removal of entries that no longer exist (cleared slots, removed days).
 */
export async function savePlan(input: unknown): Promise<ActionResult> {
  const parsed = savePlanInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const v = parsed.data;
  const { supabase, user } = await requireUser();

  const { data: updated, error: planError } = await supabase
    .from("meal_plans")
    .update({ days: v.days, persons: v.persons, start_date: v.start_date, score: v.score })
    .eq("id", v.planId)
    .eq("user_id", user.id)
    .select("id");
  if (planError || !updated || updated.length === 0) return { ok: false, error: "notFound" };

  const rows = v.entries.map((e) =>
    entryToRow(v.planId, {
      dayIndex: e.day_index,
      slot: e.slot,
      recipeId: e.recipe_id,
      skipped: e.skipped,
      servings: e.servings,
      altChoices: e.alt_choices,
      locked: e.locked,
    }),
  );
  if (rows.length > 0) {
    const { error } = await supabase
      .from("meal_plan_entries")
      .upsert(rows, { onConflict: "plan_id,day_index,slot" });
    if (error) return { ok: false, error: "generic" };
  }

  const { data: existing, error: listError } = await supabase
    .from("meal_plan_entries")
    .select("id, day_index, slot")
    .eq("plan_id", v.planId);
  if (listError) return { ok: false, error: "generic" };
  const keep = new Set(v.entries.map((e) => `${e.day_index}:${e.slot}`));
  const stale = existing.filter((r) => !keep.has(`${r.day_index}:${r.slot}`)).map((r) => r.id);
  if (stale.length > 0) {
    const { error } = await supabase.from("meal_plan_entries").delete().in("id", stale);
    if (error) return { ok: false, error: "generic" };
  }

  revalidatePath("/plans");
  return { ok: true, data: undefined };
}
