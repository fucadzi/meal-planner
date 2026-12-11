import { readFileSync } from "node:fs";
import path from "node:path";
import { parseSeed } from "../../../seed/schema";
import type { PlannerIngredient, PlannerRecipe } from "./types";

const read = (f: string): unknown =>
  JSON.parse(readFileSync(path.join(process.cwd(), "seed", f), "utf8")) as unknown;

/** Real recipes from seed/*.json converted to planner input (ids = seed keys / titles). */
export function loadSeedPlannerData(): {
  recipes: PlannerRecipe[];
  ingredients: Map<string, PlannerIngredient>;
} {
  const seed = parseSeed(read("ingredients.json"), read("recipes.json"));
  const byKey = new Map(seed.ingredients.map((i) => [i.key, i]));
  const ingredients = new Map<string, PlannerIngredient>(
    seed.ingredients.map((i) => [
      i.key,
      {
        id: i.key,
        name: i.name,
        packageSize: i.package_size,
        shelfLifeDaysOpened: i.shelf_life_days_opened,
        isPantryStaple: i.is_pantry_staple,
      },
    ]),
  );
  const recipes: PlannerRecipe[] = seed.recipes.map((r) => ({
    id: r.title,
    title: r.title,
    slots: r.slots,
    batchCookable: r.batch_cookable ?? false,
    ingredients: r.ingredients.map((ri) => {
      const ing = byKey.get(ri.i)!;
      const factor = ri.u === ing.base_unit ? 1 : ing.units[ri.u];
      return {
        ingredientId: ri.i,
        quantity: ri.q * factor,
        isOptional: ri.opt ?? false,
        altGroup: ri.alt ?? null,
      };
    }),
  }));
  return { recipes, ingredients };
}
