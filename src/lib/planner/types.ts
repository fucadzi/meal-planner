export const SLOTS = ["breakfast", "lunch", "dinner", "snack"] as const;
export type Slot = (typeof SLOTS)[number];

export const slotOrder = (slot: Slot): number => SLOTS.indexOf(slot);

export interface PlannerIngredient {
  id: string;
  name: string;
  /** Package size in base units; null = unknown (no leftover modelling). */
  packageSize: number | null;
  /** Days the ingredient stays good once opened/cut; null = effectively unlimited. */
  shelfLifeDaysOpened: number | null;
  isPantryStaple: boolean;
}

export interface PlannerRecipeIngredient {
  ingredientId: string;
  /** Quantity per ONE portion, already converted to the ingredient's base unit. */
  quantity: number;
  isOptional: boolean;
  /** Ingredients sharing a group are "VAI" options: exactly one is used. */
  altGroup: string | null;
}

export interface PlannerRecipe {
  id: string;
  title: string;
  slots: Slot[];
  batchCookable: boolean;
  ingredients: PlannerRecipeIngredient[];
}

export interface PlanEntry {
  dayIndex: number;
  slot: Slot;
  recipeId: string | null;
  skipped: boolean;
  servings: number;
  /** altGroup -> chosen ingredientId */
  altChoices: Record<string, string>;
  locked: boolean;
}

export interface PantryStock {
  ingredientId: string;
  /** Quantity in the ingredient's base unit. */
  quantity: number;
  /** Days from plan start until it expires; null = does not expire. <= 0 = already expired. */
  expiresInDays: number | null;
}

export interface ScoreWeights {
  waste: number;
  distinctIngredients: number;
  adjacentRepeat: number;
  batchBonus: number;
  /** Penalty per (recency-weighted) recent use of a recipe, per placement. */
  historyPenalty: number;
}

export const DEFAULT_WEIGHTS: ScoreWeights = {
  waste: 10,
  distinctIngredients: 1,
  adjacentRepeat: 2,
  batchBonus: -1,
  historyPenalty: 1.5,
};

export interface IngredientReport {
  ingredientId: string;
  packagesBought: number;
  /** Wasted amount as a fraction of a package (sum over lots). */
  wasteFraction: number;
}

/** Lower total is better. */
export interface ScoreReport {
  /** Sum of wasted package fractions across all ingredients. */
  totalWaste: number;
  distinctIngredients: number;
  /** Variety penalty / batch bonus contribution (already weighted). */
  adjacency: number;
  total: number;
  perIngredient: IngredientReport[];
}
