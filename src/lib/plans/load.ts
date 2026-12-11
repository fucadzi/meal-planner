import type { PlannerIngredient, PlannerRecipe } from "@/lib/planner";
import type { createClient } from "@/lib/supabase/server";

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
