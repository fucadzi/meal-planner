import { DEFAULT_WEIGHTS, type ScoreWeights } from "./types";

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * Maps the UI slider (0 = minimise waste, 1 = more variety) to score weights.
 * Distinct-ingredient and batch weights stay at their defaults.
 */
export function weightsFromVariety(variety: number): ScoreWeights {
  const v = Math.min(1, Math.max(0, Number.isFinite(variety) ? variety : 0));
  return {
    ...DEFAULT_WEIGHTS,
    waste: lerp(12, 3, v),
    adjacentRepeat: lerp(1, 8, v),
    historyPenalty: lerp(0.5, 3, v),
  };
}
