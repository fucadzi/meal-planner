"use server";

import { requireUser } from "@/lib/auth";

export interface RecipePreviewData {
  title: string;
  slots: string[];
  instructions: string | null;
  notes: string | null;
  prepAhead: boolean;
  batchCookable: boolean;
  ingredients: {
    name: string;
    quantity: number;
    quantityMax: number | null;
    unit: string;
    optional: boolean;
    altGroup: string | null;
    estimated: boolean;
  }[];
}

export async function getRecipePreview(id: string): Promise<RecipePreviewData | null> {
  const { supabase, user } = await requireUser();
  const { data: r, error } = await supabase
    .from("recipes")
    .select("*, recipe_ingredients(*, ingredients(name))")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error || !r) return null;
  return {
    title: r.title,
    slots: r.slots,
    instructions: r.instructions,
    notes: r.notes,
    prepAhead: r.prep_ahead,
    batchCookable: r.batch_cookable,
    ingredients: [...r.recipe_ingredients]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((ri) => ({
        name: ri.ingredients?.name ?? "?",
        quantity: ri.quantity,
        quantityMax: ri.quantity_max,
        unit: ri.unit,
        optional: ri.is_optional,
        altGroup: ri.alt_group,
        estimated: ri.estimated,
      })),
  };
}
