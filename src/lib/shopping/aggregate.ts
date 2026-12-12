import {
  DEFAULT_WEIGHTS,
  simulate,
  slotOrder,
  type PantryStock,
  type PlanEntry,
  type PlannerIngredient,
  type PlannerRecipe,
  type ScoreWeights,
} from "@/lib/planner";

/** Store aisle order. Unknown categories go last. */
export const CATEGORY_ORDER = [
  "vegetables",
  "fruit_berries",
  "dairy",
  "meat_fish",
  "eggs",
  "grains_bread",
  "legumes",
  "nuts_seeds",
  "canned",
  "frozen",
  "sauces",
  "pantry",
] as const;

export interface IngredientMeta {
  category: string;
  baseUnit: string;
  packageLabel: string | null;
}

export interface ShoppingItem {
  ingredientId: string;
  name: string;
  category: string;
  unit: string;
  isStaple: boolean;
  /** Total needed by the plan, base units. */
  needed: number;
  /** Covered by food at home, base units. */
  fromPantry: number;
  /** Still to buy, base units (needed - fromPantry). */
  toBuy: number;
  packageSize: number | null;
  packageLabel: string | null;
  /** Packages to buy; null when the package size is unknown or the item is a staple. */
  packages: number | null;
  /** Estimated leftover after the plan, base units; null when unknown. */
  leftover: number | null;
}

export interface AggregateInput {
  days: number;
  persons: number;
  entries: readonly PlanEntry[];
  recipes: ReadonlyMap<string, PlannerRecipe>;
  ingredients: ReadonlyMap<string, PlannerIngredient>;
  meta: ReadonlyMap<string, IngredientMeta>;
  pantry?: readonly PantryStock[];
  weights?: Partial<ScoreWeights>;
}

const EPS = 1e-9;
/** Fraction of a package (of the last one) below which we round down instead of up. */
const SMALL_OVERFLOW = 0.1;

export const categoryRank = (category: string): number => {
  const i = (CATEGORY_ORDER as readonly string[]).indexOf(category);
  return i === -1 ? CATEGORY_ORDER.length : i;
};

/**
 * Derives the shopping list from the plan. Never stored.
 * Needs come from the plan entries (servings × persons, skipped meals ignored, optional
 * ingredients ignored, one option per "VAI" group); package counts come from the planner's
 * purchase simulation so leftovers carried between meals are reused.
 */
export function aggregate(input: AggregateInput): ShoppingItem[] {
  const { days, persons, recipes, ingredients } = input;
  const pantry = input.pantry ?? [];
  const sim = simulate(
    {
      days,
      persons,
      recipes,
      ingredients,
      pantry,
      weights: { ...DEFAULT_WEIGHTS, ...input.weights },
    },
    input.entries,
  );
  const packagesById = new Map(sim.perIngredient.map((r) => [r.ingredientId, r.packagesBought]));

  const needed = new Map<string, number>();
  const active = input.entries
    .filter(
      (e) =>
        !e.skipped &&
        e.recipeId !== null &&
        e.dayIndex >= 0 &&
        e.dayIndex < days &&
        recipes.has(e.recipeId),
    )
    .sort((a, b) => a.dayIndex - b.dayIndex || slotOrder(a.slot) - slotOrder(b.slot));

  for (const entry of active) {
    const recipe = recipes.get(entry.recipeId as string) as PlannerRecipe;
    const scale = entry.servings * persons;
    const choices = sim.resolved.get(`${entry.dayIndex}:${entry.slot}`) ?? {};
    for (const ri of recipe.ingredients) {
      if (ri.isOptional) continue;
      if (ri.altGroup !== null && choices[ri.altGroup] !== ri.ingredientId) continue;
      needed.set(ri.ingredientId, (needed.get(ri.ingredientId) ?? 0) + ri.quantity * scale);
    }
  }

  const items: ShoppingItem[] = [];
  for (const [id, qty] of needed) {
    const ing = ingredients.get(id);
    if (!ing) continue;
    const meta = input.meta.get(id);
    const pantryQty = ing.isPantryStaple
      ? 0
      : pantry
          .filter((p) => p.ingredientId === id && (p.expiresInDays === null || p.expiresInDays > 0))
          .reduce((s, p) => s + p.quantity, 0);
    const fromPantry = Math.min(pantryQty, qty);
    const toBuy = Math.max(0, qty - fromPantry);
    const pkg = ing.packageSize !== null && ing.packageSize > 0 ? ing.packageSize : null;
    let packages = ing.isPantryStaple || pkg === null ? null : (packagesById.get(id) ?? 0);
    if (packages !== null && pkg !== null) {
      // Overflowing a package only slightly: buy one fewer instead of rounding up.
      const ratio = toBuy / pkg;
      const whole = Math.floor(ratio + EPS);
      if (whole >= 1 && packages > whole && ratio - whole <= SMALL_OVERFLOW) packages = whole;
    }
    const leftover =
      packages !== null && pkg !== null && packages > 0 ? Math.max(0, packages * pkg - toBuy) : null;
    items.push({
      ingredientId: id,
      name: ing.name,
      category: meta?.category ?? "pantry",
      unit: meta?.baseUnit ?? "g",
      isStaple: ing.isPantryStaple,
      needed: qty,
      fromPantry: fromPantry < EPS ? 0 : fromPantry,
      toBuy: toBuy < EPS ? 0 : toBuy,
      packageSize: pkg,
      packageLabel: meta?.packageLabel ?? null,
      packages,
      leftover,
    });
  }

  return items.sort(
    (a, b) =>
      categoryRank(a.category) - categoryRank(b.category) || a.name.localeCompare(b.name, "lv"),
  );
}
