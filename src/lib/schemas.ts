import { z } from "zod";

export const SLOT_VALUES = ["breakfast", "lunch", "dinner", "snack"] as const;
export const CATEGORY_VALUES = [
  "vegetables", "fruit_berries", "dairy", "meat_fish", "eggs", "grains_bread",
  "legumes", "nuts_seeds", "canned", "frozen", "sauces", "pantry",
] as const;
export const DISH_TYPES = ["breakfast", "soup", "main", "snack"] as const;
export const BASE_UNITS = ["g", "ml", "pcs"] as const;

export const recipeIngredientInput = z.object({
  ingredient_id: z.uuid("Izvēlies produktu"),
  quantity: z.number("Norādi daudzumu").min(0),
  quantity_max: z.number().positive().nullable(),
  unit: z.string().min(1, "Izvēlies vienību"),
  is_optional: z.boolean(),
  alt_group: z.string().trim().max(40).nullable(),
  estimated: z.boolean(),
});

export const recipeInput = z
  .object({
    id: z.uuid().nullable(),
    title: z.string().trim().min(1, "Norādi nosaukumu").max(200),
    slots: z.array(z.enum(SLOT_VALUES)).min(1, "Izvēlies vismaz vienu ēdienreizi"),
    dish_type: z.enum(DISH_TYPES),
    instructions: z.string().nullable(),
    notes: z.string().nullable(),
    prep_ahead: z.boolean(),
    batch_cookable: z.boolean(),
    is_active: z.boolean(),
    ingredients: z.array(recipeIngredientInput).min(1, "Pievieno vismaz vienu sastāvdaļu"),
  })
  .superRefine((v, ctx) => {
    v.ingredients.forEach((ing, i) => {
      if (ing.quantity_max !== null && ing.quantity_max < ing.quantity) {
        ctx.addIssue({
          code: "custom",
          path: ["ingredients", i, "quantity_max"],
          message: "Max nedrīkst būt mazāks par min",
        });
      }
    });
  });

export type RecipeInput = z.infer<typeof recipeInput>;

export const ingredientInput = z
  .object({
    id: z.uuid().nullable(),
    name: z.string().trim().min(1, "Norādi nosaukumu").max(120),
    category: z.enum(CATEGORY_VALUES),
    base_unit: z.enum(BASE_UNITS),
    package_size: z.number().positive().nullable(),
    package_label: z.string().trim().max(80).nullable(),
    shelf_life_days_opened: z.number().int().positive().nullable(),
    is_pantry_staple: z.boolean(),
    units: z.array(
      z.object({
        unit: z.string().trim().min(1, "Norādi vienību").max(20),
        to_base: z.number("Norādi skaitli").positive(),
      }),
    ),
  })
  .superRefine((v, ctx) => {
    const seen = new Set<string>([v.base_unit]);
    v.units.forEach((u, i) => {
      if (seen.has(u.unit)) {
        ctx.addIssue({ code: "custom", path: ["units", i, "unit"], message: "Vienība atkārtojas" });
      }
      seen.add(u.unit);
    });
  });

export type IngredientInput = z.infer<typeof ingredientInput>;

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

/** Ingredient as offered in the recipe editor's picker. */
export interface IngredientOption {
  id: string;
  name: string;
  base_unit: (typeof BASE_UNITS)[number];
  /** Extra units with conversions, e.g. "ēdamk.". */
  units: string[];
}
