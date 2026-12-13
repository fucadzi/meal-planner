import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { lv } from "@/messages/lv";
import type { RecipeInput } from "@/lib/schemas";
import { RecipeForm } from "../RecipeForm";
import { loadIngredientOptions } from "../options";

export const instant = false;

export default async function EditRecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await requireUser();

  const { data: recipe, error } = await supabase
    .from("recipes")
    .select("*, recipe_ingredients(*)")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error || !recipe) notFound();

  const options = await loadIngredientOptions();
  const initial: RecipeInput = {
    id: recipe.id,
    title: recipe.title,
    slots: recipe.slots,
    dish_type: recipe.dish_type,
    instructions: recipe.instructions,
    notes: recipe.notes,
    prep_ahead: recipe.prep_ahead,
    batch_cookable: recipe.batch_cookable,
    is_active: recipe.is_active,
    ingredients: [...recipe.recipe_ingredients]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((ri) => ({
        ingredient_id: ri.ingredient_id,
        quantity: ri.quantity,
        quantity_max: ri.quantity_max,
        unit: ri.unit,
        is_optional: ri.is_optional,
        alt_group: ri.alt_group,
        estimated: ri.estimated,
      })),
  };

  return (
    <>
      <h1 className="text-2xl font-semibold">{lv.recipes.editTitle}</h1>
      <RecipeForm initial={initial} ingredients={options} />
    </>
  );
}
