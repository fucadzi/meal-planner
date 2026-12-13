"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { loadPantry } from "@/lib/pantry/load";
import { toPantryStock } from "@/lib/pantry/stock";
import { generatePlan, weightsFromVariety } from "@/lib/planner";
import { describePlannerError } from "@/lib/plans/errors";
import { loadPlannerData, loadRecipeHistory } from "@/lib/plans/load";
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
    required: formData.getAll("required").map(String),
    includeIngredients: formData.getAll("include_ingredient").map(String),
    excludeIngredients: formData.getAll("exclude_ingredient").map(String),
  });
  if (!parsed.success) return { error: lv.errors.invalid };
  const input = parsed.data;

  const startDate = new Date().toISOString().slice(0, 10);
  const { supabase, user } = await requireUser();
  const data = await loadPlannerData(supabase, user.id);
  const ingredients = new Map(data.ingredients.map((i) => [i.id, i]));
  const pantry = toPantryStock(await loadPantry(supabase, user.id), ingredients, startDate);
  const history = await loadRecipeHistory(supabase, user.id);
  const seed = Math.floor(Math.random() * 2 ** 31);

  const requiredSet = new Set(input.required);
  const excludedIngredients = new Set(input.excludeIngredients);
  const usesIngredient = (r: (typeof data.recipes)[number], ids: Set<string>): boolean =>
    r.ingredients.some((ri) => !ri.isOptional && ids.has(ri.ingredientId));
  // Excluded products also match optional ingredients: the recipe would still show them.
  const usesExcluded = (r: (typeof data.recipes)[number]): boolean =>
    r.ingredients.some((ri) => excludedIngredients.has(ri.ingredientId));

  // Recipes with an excluded product are always excluded; otherwise required recipes win
  // over explicitly excluded recipes.
  const excludedIds = new Set(input.excluded);
  for (const id of requiredSet) excludedIds.delete(id);
  for (const r of data.recipes) {
    if (usesExcluded(r)) excludedIds.add(r.id);
  }

  const available = data.recipes.filter((r) => !excludedIds.has(r.id));
  const required = new Set([...requiredSet].filter((id) => available.some((r) => r.id === id)));

  // For each product to include, make sure at least one recipe containing it is required.
  for (const ingId of new Set(input.includeIngredients)) {
    if (excludedIngredients.has(ingId)) continue;
    const covered = available.some((r) => required.has(r.id) && usesIngredient(r, new Set([ingId])));
    if (covered) continue;
    const options = available.filter((r) => !required.has(r.id) && usesIngredient(r, new Set([ingId])));
    if (options.length === 0) continue;
    required.add(options[Math.floor(Math.random() * options.length)].id);
  }
  const excluded = excludedIds;

  const result = generatePlan({
    days: input.days,
    persons: input.persons,
    recipes: available,
    required: [...required],
    ingredients,
    locked: [],
    pantry,
    seed,
    weights: weightsFromVariety(input.variety),
    history,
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
      settings: { variety: input.variety, excluded: [...excluded], seed },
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

/** Marks a plan as used/reused today, so its recipes are de-prioritised in future plans. */
export async function markPlanUsed(formData: FormData): Promise<void> {
  const id = formData.get("id");
  if (typeof id !== "string") return;
  const { supabase, user } = await requireUser();
  const { data: plan } = await supabase
    .from("meal_plans")
    .select("settings")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!plan) return;
  const current =
    plan.settings && typeof plan.settings === "object" && !Array.isArray(plan.settings) ? plan.settings : {};
  await supabase
    .from("meal_plans")
    .update({ settings: { ...current, usedAt: new Date().toISOString().slice(0, 10) } })
    .eq("id", id)
    .eq("user_id", user.id);
  revalidatePath("/plans");
}

export async function deletePlan(formData: FormData): Promise<void> {
  const id = formData.get("id");
  if (typeof id !== "string") return;
  const { supabase, user } = await requireUser();
  await supabase.from("meal_plans").delete().eq("id", id).eq("user_id", user.id);
  revalidatePath("/plans");
}
