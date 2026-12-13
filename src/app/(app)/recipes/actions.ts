"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { recipeInput, type ActionResult } from "@/lib/schemas";

export async function saveRecipe(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = recipeInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const v = parsed.data;
  const { supabase, user } = await requireUser();

  const row = {
    title: v.title,
    slots: v.slots,
    dish_type: v.dish_type,
    instructions: v.instructions || null,
    notes: v.notes || null,
    prep_ahead: v.prep_ahead,
    batch_cookable: v.batch_cookable,
    is_active: v.is_active,
  };

  let id = v.id;
  if (id) {
    const { data, error } = await supabase
      .from("recipes")
      .update(row)
      .eq("id", id)
      .eq("user_id", user.id)
      .select("id");
    if (error || !data || data.length === 0) return { ok: false, error: "notFound" };
  } else {
    const { data, error } = await supabase
      .from("recipes")
      .insert({ ...row, user_id: user.id, source: "user" })
      .select("id")
      .single();
    if (error || !data) return { ok: false, error: "generic" };
    id = data.id;
  }

  // Insert the new rows first, then delete the previous ones, so a failure never loses data.
  const { data: oldRows, error: oldError } = await supabase
    .from("recipe_ingredients")
    .select("id")
    .eq("recipe_id", id);
  if (oldError) return { ok: false, error: "generic" };

  const { error: insError } = await supabase.from("recipe_ingredients").insert(
    v.ingredients.map((ing, i) => ({
      recipe_id: id,
      ingredient_id: ing.ingredient_id,
      quantity: ing.quantity,
      quantity_max: ing.quantity_max,
      unit: ing.unit,
      is_optional: ing.is_optional,
      alt_group: ing.alt_group || null,
      estimated: ing.estimated,
      sort_order: i,
    })),
  );
  if (insError) return { ok: false, error: "generic" };

  const oldIds = (oldRows ?? []).map((r) => r.id);
  if (oldIds.length > 0) {
    const { error: delError } = await supabase.from("recipe_ingredients").delete().in("id", oldIds);
    if (delError) return { ok: false, error: "generic" };
  }

  revalidatePath("/recipes");
  revalidatePath(`/recipes/${id}`);
  return { ok: true, data: { id } };
}

/** Soft enable/disable (recipes are never hard-deleted). */
export async function setRecipeActive(formData: FormData): Promise<void> {
  const id = formData.get("id");
  const active = formData.get("active") === "true";
  if (typeof id !== "string") return;
  const { supabase, user } = await requireUser();
  await supabase.from("recipes").update({ is_active: active }).eq("id", id).eq("user_id", user.id);
  revalidatePath("/recipes");
}
