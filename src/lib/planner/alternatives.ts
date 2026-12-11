import { buildCounts, placementViolation, type PlacementViolationKind } from "./constraints";
import { entryKey, simulate, type SimContext } from "./scoring";
import {
  DEFAULT_WEIGHTS,
  type PantryStock,
  type PlanEntry,
  type PlannerIngredient,
  type PlannerRecipe,
  type ScoreWeights,
  type Slot,
} from "./types";

export interface Alternative {
  recipeId: string;
  /** Resolved "VAI" choices if this recipe replaced the current entry. */
  altChoices: Record<string, string>;
  /** Change in total score (negative = better). */
  scoreDelta: number;
  /** Change in wasted package fractions (negative = less waste). */
  wasteDelta: number;
  /** Change in number of distinct ingredients to buy. */
  distinctDelta: number;
  valid: boolean;
  reason?: PlacementViolationKind;
  isCurrent: boolean;
}

export interface AlternativesInput {
  days: number;
  persons: number;
  recipes: PlannerRecipe[];
  ingredients: Map<string, PlannerIngredient>;
  pantry: PantryStock[];
  weights?: Partial<ScoreWeights>;
  entries: PlanEntry[];
  dayIndex: number;
  slot: Slot;
}

/** Every recipe allowed in the slot, valid ones first, sorted by score delta. */
export function rankAlternatives(input: AlternativesInput): Alternative[] {
  const ctx: SimContext = {
    days: input.days,
    persons: input.persons,
    recipes: new Map(input.recipes.map((r) => [r.id, r])),
    ingredients: input.ingredients,
    pantry: input.pantry,
    weights: { ...DEFAULT_WEIGHTS, ...input.weights },
  };
  const key = entryKey(input.dayIndex, input.slot);
  const current = input.entries.find((e) => entryKey(e.dayIndex, e.slot) === key);
  const others = input.entries.filter((e) => e !== current);
  const base = simulate(ctx, input.entries);
  const counts = buildCounts(others, input.days);

  const result: Alternative[] = [];
  for (const recipe of input.recipes) {
    if (!recipe.slots.includes(input.slot)) continue;
    const reason = placementViolation(counts, input.days, recipe.id, input.dayIndex);
    const candidate: PlanEntry = {
      dayIndex: input.dayIndex,
      slot: input.slot,
      recipeId: recipe.id,
      skipped: false,
      servings: current?.servings ?? 1,
      altChoices: {},
      locked: false,
    };
    const sim = simulate(ctx, [...others, candidate]);
    result.push({
      recipeId: recipe.id,
      altChoices: sim.resolved.get(key) ?? {},
      scoreDelta: sim.total - base.total,
      wasteDelta: sim.totalWaste - base.totalWaste,
      distinctDelta: sim.distinctIngredients - base.distinctIngredients,
      valid: reason === null,
      reason: reason ?? undefined,
      isCurrent: current?.recipeId === recipe.id,
    });
  }
  return result.sort(
    (a, b) => Number(b.valid) - Number(a.valid) || a.scoreDelta - b.scoreDelta,
  );
}
