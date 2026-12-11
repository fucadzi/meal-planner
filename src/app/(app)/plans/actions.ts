"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { loadPantry } from "@/lib/pantry/load";
import { toPantryStock } from "@/lib/pantry/stock";
import { generatePlan, weightsFromVariety } from "@/lib/planner";
import { describePlannerError } from "@/lib/plans/errors";
import { loadPlannerData } from "@/lib/plans/load";
import { entryToRow } from "@/lib/plans/mapping";
import { createPlanInput } from "@/lib/plans/schemas";
import { lv } from "@/messages/lv";

export interface CreatePlanState {
  error?: string;
}

export async function createPlan(_prev: CreatePlanState, formData: FormData): Promise<CreatePlanState> {
  const parsed = createPlanInput.safeParse({
    name: formData.get("name"),
    days: Number(formData.get("days")),
    persons: Number(formData.get("persons")),
    variety: Number(formData.get("variety")) / 100,
    excluded: formData.getAll("excluded").map(String),
  });
  if (!parsed.success) return { error: lv.errors.invalid };
  const input = parsed.data;

  const startDate = new Date().toISOString().slice(0, 10);
  const { supabase, user } = await requireUser();
  const data = await loadPlannerData(supabase, user.id);
  const ingredients = new Map(data.ingredients.map((i) => [i.id, i]));
  const pantry = toPantryStock(await loadPantry(supabase, user.id), ingredients, startDate);
  const excluded = new Set(input.excluded);
  const seed = Math.floor(Math.random() * 2 ** 31);

  const result = generatePlan({
    days: input.days,
    persons: input.persons,
    recipes: data.recipes.filter((r) => !excluded.has(r.id)),
    ingredients,
    locked: [],
    pantry,
    seed,
    weights: weightsFromVariety(input.variety),
  });
  if (!result.ok) return { error: describePlannerError(result.error) };

  const { data: plan, error } = await supabase
    .from("meal_plans")
    .insert({
      user_id: user.id,
      name: input.name,
      start_date: startDate,
      days: input.days,
      persons: input.persons,
      status: "draft",
      settings: { variety: input.variety, excluded: input.excluded, seed },
      score: {
        totalWaste: result.report.totalWaste,
        distinctIngredients: result.report.distinctIngredients,
        total: result.report.total,
      },
    })
    .select("id")
    .single();
  if (error || !plan) return { error: lv.errors.generic };

  const { error: entriesError } = await supabase
    .from("meal_plan_entries")
    .insert(result.entries.map((e) => entryToRow(plan.id, e)));
  if (entriesError) {
    await supabase.from("meal_plans").delete().eq("id", plan.id);
    return { error: lv.errors.generic };
  }

  revalidatePath("/plans");
  redirect(`/plans/${plan.id}`);
}

export async function deletePlan(formData: FormData): Promise<void> {
  const id = formData.get("id");
  if (typeof id !== "string") return;
  const { supabase, user } = await requireUser();
  await supabase.from("meal_plans").delete().eq("id", id).eq("user_id", user.id);
  revalidatePath("/plans");
}
