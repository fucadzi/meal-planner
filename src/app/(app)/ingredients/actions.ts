"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import {
  ingredientInput,
  type ActionResult,
  type IngredientOption,
} from "@/lib/schemas";

export async function saveIngredient(input: unknown): Promise<ActionResult<IngredientOption>> {
  const parsed = ingredientInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const v = parsed.data;
  const { supabase, user } = await requireUser();

  const row = {
    name: v.name,
    category: v.category,
    base_unit: v.base_unit,
    package_size: v.package_size,
    package_label: v.package_label || null,
    shelf_life_days_opened: v.shelf_life_days_opened,
    is_pantry_staple: v.is_pantry_staple,
  };

  let id = v.id;
  if (id) {
    const { error } = await supabase
      .from("ingredients")
      .update(row)
      .eq("id", id)
      .eq("user_id", user.id);
    if (error) return { ok: false, error: error.code === "23505" ? "duplicate" : "generic" };
  } else {
    const { data, error } = await supabase
      .from("ingredients")
      .insert({ ...row, user_id: user.id })
      .select("id")
      .single();
    if (error || !data) return { ok: false, error: error?.code === "23505" ? "duplicate" : "generic" };
    id = data.id;
  }

  // Replace the unit conversions.
  const { error: delError } = await supabase.from("ingredient_units").delete().eq("ingredient_id", id);
  if (delError) return { ok: false, error: "generic" };
  if (v.units.length > 0) {
    const { error: insError } = await supabase
      .from("ingredient_units")
      .insert(v.units.map((u) => ({ ingredient_id: id, unit: u.unit, to_base: u.to_base })));
    if (insError) return { ok: false, error: "generic" };
  }

  revalidatePath("/ingredients");
  revalidatePath("/recipes", "layout");
  return {
    ok: true,
    data: { id, name: v.name, base_unit: v.base_unit, units: v.units.map((u) => u.unit) },
  };
}
