import { z } from "zod";

export const categorySchema = z.enum([
  "vegetables", "fruit_berries", "dairy", "meat_fish", "eggs", "grains_bread",
  "legumes", "nuts_seeds", "canned", "frozen", "sauces", "pantry",
]);

export const ingredientSchema = z.object({
  key: z.string().regex(/^[a-z0-9_]+$/),
  name: z.string().min(1),
  category: categorySchema,
  base_unit: z.enum(["g", "ml", "pcs"]),
  package_size: z.number().positive().nullable(),
  package_label: z.string().nullable(),
  shelf_life_days_opened: z.number().int().positive().nullable(),
  is_pantry_staple: z.boolean(),
  units: z.record(z.string(), z.number().positive()),
});

export const recipeIngredientSchema = z.object({
  i: z.string(),
  q: z.number().nonnegative(),
  max: z.number().positive().optional(),
  u: z.string(),
  opt: z.boolean().optional(),
  alt: z.string().optional(),
  est: z.boolean().optional(),
});

export const recipeSchema = z.object({
  title: z.string().min(1),
  slots: z.array(z.enum(["breakfast", "lunch", "dinner", "snack"])).min(1),
  dish_type: z.enum(["breakfast", "soup", "snack", "main"]).optional(),
  instructions: z.string().optional(),
  notes: z.string().optional(),
  prep_ahead: z.boolean().optional(),
  batch_cookable: z.boolean().optional(),
  ingredients: z.array(recipeIngredientSchema).min(1),
});

export type SeedIngredient = z.infer<typeof ingredientSchema>;
export type SeedRecipe = z.infer<typeof recipeSchema>;

export interface SeedData {
  ingredients: SeedIngredient[];
  recipes: SeedRecipe[];
}

/** Validates both files and cross-checks references and unit conversions. */
export function parseSeed(ingredientsRaw: unknown, recipesRaw: unknown): SeedData {
  const ingredients = z.array(ingredientSchema).parse(ingredientsRaw);
  const recipes = z.array(recipeSchema).parse(recipesRaw);

  const byKey = new Map<string, SeedIngredient>();
  for (const ing of ingredients) {
    if (byKey.has(ing.key)) throw new Error(`Duplicate ingredient key: ${ing.key}`);
    byKey.set(ing.key, ing);
  }
  const titles = new Set<string>();
  for (const r of recipes) {
    if (titles.has(r.title)) throw new Error(`Duplicate recipe title: ${r.title}`);
    titles.add(r.title);
    for (const ri of r.ingredients) {
      const ing = byKey.get(ri.i);
      if (!ing) throw new Error(`${r.title}: unknown ingredient "${ri.i}"`);
      if (ri.u !== ing.base_unit && !(ri.u in ing.units)) {
        throw new Error(`${r.title}: no conversion for unit "${ri.u}" of "${ri.i}"`);
      }
      if (ri.max !== undefined && ri.max < ri.q) {
        throw new Error(`${r.title}: max < min for "${ri.i}"`);
      }
    }
  }
  return { ingredients, recipes };
}
