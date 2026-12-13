import type { PlannerIngredient, PlannerRecipe } from "@/lib/planner";
import type { createClient } from "@/lib/supabase/server";
import { parseSettings } from "./schemas";

type Db = Awaited<ReturnType<typeof createClient>>;

/** Serializable planner input, safe to pass from a Server Component to a Client Component. */
export interface PlannerData {
  /** Active recipes with ingredient quantities converted to base units. */
  recipes: PlannerRecipe[];
  ingredients: PlannerIngredient[];
  /** Titles of ALL the user's recipes (also disabled ones referenced by old plans). */
  titles: Record<string, string>;
  ingredientNames: Record<string, string>;
  /** Category, base unit and package label per ingredient, for the shopping list. */
  meta: Record<string, { category: string; baseUnit: string; packageLabel: string | null }>;
}

const HISTORY_HALF_LIFE_DAYS = 14;
const HISTORY_MAX_AGE_DAYS = 60;
const DAY_MS = 86_400_000;

/**
 * Time-decayed recipe usage from plans the user actually used: plans marked "used"
 * (settings.usedAt) or currently active (start_date). Weight per use halves every
 * 14 days and is ignored after 60 days. Draft plans never marked as used don't count.
 */
export async function loadRecipeHistory(
  supabase: Db,
  userId: string,
  opts: { excludePlanId?: string; now?: Date } = {},
): Promise<Map<string, number>> {
  const now = (opts.now ?? new Date()).getTime();
  const { data: plans, error } = await supabase
    .from("meal_plans")
    .select("id, start_date, status, settings")
    .eq("user_id", userId);
  if (error) throw new Error(error.message);

  const weights = new Map<string, number>();
  for (const p of plans) {
    if (p.id === opts.excludePlanId) continue;
    const usedAt = parseSettings(p.settings).usedAt;
    const ref = usedAt ?? (p.status === "active" ? p.start_date : null);
    if (!ref) continue;
    const age = Math.max(0, (now - new Date(`${ref}T00:00:00Z`).getTime()) / DAY_MS);
    if (age > HISTORY_MAX_AGE_DAYS) continue;
    weights.set(p.id, Math.pow(0.5, age / HISTORY_HALF_LIFE_DAYS));
  }
  if (weights.size === 0) return new Map();

  const { data: rows, error: entriesError } = await supabase
    .from("meal_plan_entries")
    .select("plan_id, recipe_id")
    .in("plan_id", [...weights.keys()])
    .not("recipe_id", "is", null);
  if (entriesError) throw new Error(entriesError.message);

  const history = new Map<string, number>();
  for (const row of rows) {
    if (!row.recipe_id) continue;
    history.set(row.recipe_id, (history.get(row.recipe_id) ?? 0) + (weights.get(row.plan_id) ?? 0));
  }
  return history;
}

export async function loadPlannerData(supabase: Db, userId: string): Promise<PlannerData> {
  const [ingRes, recRes] = await Promise.all([
    supabase
      .from("ingredients")
      .select("id, name, base_unit, category, package_label, package_size, shelf_life_days_opened, is_pantry_staple, ingredient_units(unit, to_base)")
      .eq("user_id", userId),
    supabase
      .from("recipes")
      .select("id, title, slots, batch_cookable, is_active, recipe_ingredients(ingredient_id, quantity, unit, is_optional, alt_group, sort_order)")
      .eq("user_id", userId),
  ]);
  if (ingRes.error) throw new Error(ingRes.error.message);
  if (recRes.error) throw new Error(recRes.error.message);

  const conversions = new Map<string, { base: string; units: Map<string, number> }>();
  const ingredients: PlannerIngredient[] = [];
  const ingredientNames: Record<string, string> = {};
  const meta: PlannerData["meta"] = {};
  for (const i of ingRes.data) {
    conversions.set(i.id, {
      base: i.base_unit,
      units: new Map(i.ingredient_units.map((u) => [u.unit, u.to_base])),
    });
    ingredientNames[i.id] = i.name;
    meta[i.id] = { category: i.category, baseUnit: i.base_unit, packageLabel: i.package_label };
    ingredients.push({
      id: i.id,
      name: i.name,
      packageSize: i.package_size,
      shelfLifeDaysOpened: i.shelf_life_days_opened,
      isPantryStaple: i.is_pantry_staple,
    });
  }

  const titles: Record<string, string> = {};
  const recipes: PlannerRecipe[] = [];
  for (const r of recRes.data) {
    titles[r.id] = r.title;
    if (!r.is_active) continue;
    const rows = [...r.recipe_ingredients].sort((a, b) => a.sort_order - b.sort_order);
    recipes.push({
      id: r.id,
      title: r.title,
      slots: r.slots,
      batchCookable: r.batch_cookable,
      ingredients: rows.flatMap((ri) => {
        const conv = conversions.get(ri.ingredient_id);
        const factor = conv ? (ri.unit === conv.base ? 1 : conv.units.get(ri.unit)) : undefined;
        if (factor === undefined) return []; // unknown unit: skip rather than guess
        return [
          {
            ingredientId: ri.ingredient_id,
            quantity: ri.quantity * factor,
            isOptional: ri.is_optional,
            altGroup: ri.alt_group,
          },
        ];
      }),
    });
  }
  return { recipes, ingredients, titles, ingredientNames, meta };
}
