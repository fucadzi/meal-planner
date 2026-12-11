import { requireUser } from "@/lib/auth";
import type { IngredientOption } from "@/lib/schemas";

/** The signed-in user's ingredients, shaped for the recipe editor's picker. */
export async function loadIngredientOptions(): Promise<IngredientOption[]> {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("ingredients")
    .select("id, name, base_unit, ingredient_units(unit)")
    .eq("user_id", user.id)
    .order("name");
  if (error) throw new Error(error.message);
  return data.map((i) => ({
    id: i.id,
    name: i.name,
    base_unit: i.base_unit as IngredientOption["base_unit"],
    units: i.ingredient_units.map((u) => u.unit),
  }));
}
