import { lv } from "@/messages/lv";
import type { RecipeInput } from "@/lib/schemas";
import { RecipeForm } from "../RecipeForm";
import { loadIngredientOptions } from "../options";

const blank: RecipeInput = {
  id: null,
  title: "",
  slots: [],
  dish_type: "main",
  instructions: null,
  notes: null,
  prep_ahead: false,
  batch_cookable: false,
  is_active: true,
  ingredients: [],
};

export const instant = false;

export default async function NewRecipePage() {
  const options = await loadIngredientOptions();
  return (
    <>
      <h1 className="text-2xl font-semibold">{lv.recipes.new}</h1>
      <RecipeForm initial={blank} ingredients={options} />
    </>
  );
}
