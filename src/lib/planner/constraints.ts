import type { PlanEntry, PlannerRecipe, Slot } from "./types";

export const WINDOW_DAYS = 7;
export const MAX_PER_WINDOW = 3;
export const MAX_CONSECUTIVE_DAYS = 3;

/** Short plans repeat less: <=2 days no repeats, <=4 days at most 2 uses. */
export function maxPerWindow(days: number): number {
  if (days <= 2) return 1;
  if (days <= 4) return 2;
  return MAX_PER_WINDOW;
}

export type PlacementViolationKind = "same_day_repeat" | "window_limit" | "consecutive_days";
export type ViolationKind =
  | PlacementViolationKind
  | "slot_mismatch"
  | "duplicate_entry"
  | "unknown_recipe"
  | "day_out_of_range";

export interface Violation {
  kind: ViolationKind;
  recipeId: string | null;
  dayIndex: number;
  slot: Slot | null;
}

/** recipeId -> number of uses per day (index = dayIndex). Skipped entries are not counted. */
export type UsageCounts = Map<string, number[]>;

export function buildCounts(entries: readonly PlanEntry[], days: number): UsageCounts {
  const counts: UsageCounts = new Map();
  for (const e of entries) {
    if (e.skipped || e.recipeId === null || e.dayIndex < 0 || e.dayIndex >= days) continue;
    let arr = counts.get(e.recipeId);
    if (!arr) {
      arr = new Array<number>(days).fill(0);
      counts.set(e.recipeId, arr);
    }
    arr[e.dayIndex] += 1;
  }
  return counts;
}

export function bump(
  counts: UsageCounts,
  recipeId: string,
  dayIndex: number,
  days: number,
  delta: number,
): void {
  let arr = counts.get(recipeId);
  if (!arr) {
    arr = new Array<number>(days).fill(0);
    counts.set(recipeId, arr);
  }
  arr[dayIndex] += delta;
}

/** Would adding ONE more use of the recipe on dayIndex break a hard rule? */
export function placementViolation(
  counts: UsageCounts,
  days: number,
  recipeId: string,
  dayIndex: number,
): PlacementViolationKind | null {
  const arr = counts.get(recipeId);
  const at = (d: number): number => arr?.[d] ?? 0;

  if (at(dayIndex) > 0) return "same_day_repeat";

  const lo = Math.max(0, dayIndex - (WINDOW_DAYS - 1));
  const hi = Math.min(dayIndex, Math.max(0, days - WINDOW_DAYS));
  for (let w = lo; w <= hi; w++) {
    let sum = 1;
    for (let d = w; d < Math.min(w + WINDOW_DAYS, days); d++) sum += at(d);
    if (sum > maxPerWindow(days)) return "window_limit";
  }

  let run = 1;
  for (let d = dayIndex - 1; d >= 0 && at(d) > 0; d--) run++;
  for (let d = dayIndex + 1; d < days && at(d) > 0; d++) run++;
  if (run > MAX_CONSECUTIVE_DAYS) return "consecutive_days";

  return null;
}

/** All rule breaks for one recipe's per-day usage. dayIndex marks the offending day. */
export function recipeCountViolations(
  arr: readonly number[],
  days: number,
): { kind: PlacementViolationKind; dayIndex: number }[] {
  const out: { kind: PlacementViolationKind; dayIndex: number }[] = [];
  const seen = new Set<string>();
  const add = (kind: PlacementViolationKind, dayIndex: number): void => {
    const key = `${kind}:${dayIndex}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push({ kind, dayIndex });
    }
  };

  for (let d = 0; d < days; d++) if ((arr[d] ?? 0) > 1) add("same_day_repeat", d);

  const lastStart = Math.max(0, days - WINDOW_DAYS);
  for (let w = 0; w <= lastStart; w++) {
    let sum = 0;
    for (let d = w; d < Math.min(w + WINDOW_DAYS, days); d++) {
      sum += arr[d] ?? 0;
      if ((arr[d] ?? 0) > 0 && sum > maxPerWindow(days)) add("window_limit", d);
    }
  }

  let run = 0;
  for (let d = 0; d < days; d++) {
    if ((arr[d] ?? 0) > 0) {
      run++;
      if (run > MAX_CONSECUTIVE_DAYS) add("consecutive_days", d);
    } else {
      run = 0;
    }
  }
  return out;
}

export interface PlanToValidate {
  days: number;
  entries: readonly PlanEntry[];
  recipes: ReadonlyMap<string, PlannerRecipe>;
}

/** Checks the hard constraints of a (possibly hand-edited) plan. Never throws. */
export function validatePlan(plan: PlanToValidate): Violation[] {
  const { days, entries, recipes } = plan;
  const violations: Violation[] = [];
  const seenSlots = new Set<string>();

  for (const e of entries) {
    if (e.dayIndex < 0 || e.dayIndex >= days) {
      violations.push({ kind: "day_out_of_range", recipeId: e.recipeId, dayIndex: e.dayIndex, slot: e.slot });
      continue;
    }
    const key = `${e.dayIndex}:${e.slot}`;
    if (seenSlots.has(key)) {
      violations.push({ kind: "duplicate_entry", recipeId: e.recipeId, dayIndex: e.dayIndex, slot: e.slot });
    }
    seenSlots.add(key);

    if (e.skipped || e.recipeId === null) continue;
    const recipe = recipes.get(e.recipeId);
    if (!recipe) {
      violations.push({ kind: "unknown_recipe", recipeId: e.recipeId, dayIndex: e.dayIndex, slot: e.slot });
    } else if (!recipe.slots.includes(e.slot)) {
      violations.push({ kind: "slot_mismatch", recipeId: e.recipeId, dayIndex: e.dayIndex, slot: e.slot });
    }
  }

  for (const [recipeId, arr] of buildCounts(entries, days)) {
    for (const v of recipeCountViolations(arr, days)) {
      const entry = entries.find(
        (e) => e.recipeId === recipeId && !e.skipped && e.dayIndex === v.dayIndex,
      );
      violations.push({ kind: v.kind, recipeId, dayIndex: v.dayIndex, slot: entry?.slot ?? null });
    }
  }
  return violations;
}
