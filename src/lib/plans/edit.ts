import {
  entryKey,
  generatePlan,
  rankAlternatives,
  slotOrder,
  type PantryStock,
  type PlanEntry,
  type PlannerError,
  type PlannerIngredient,
  type PlannerRecipe,
  type ScoreWeights,
  type Slot,
} from "@/lib/planner";

/** Pure plan-editing operations. Every function returns new data and never mutates input. */

export interface PlanSnapshot {
  days: number;
  persons: number;
  startDate: string;
  entries: PlanEntry[];
}

export interface PlannerEnv {
  /** Recipes the planner may use (active and not excluded). */
  recipes: PlannerRecipe[];
  ingredients: Map<string, PlannerIngredient>;
  pantry: PantryStock[];
  weights?: Partial<ScoreWeights>;
}

export type EditOutcome<T> = { ok: true; value: T } | { ok: false; error: PlannerError | "no_alternative" };

export function sortEntries(entries: readonly PlanEntry[]): PlanEntry[] {
  return [...entries].sort((a, b) => a.dayIndex - b.dayIndex || slotOrder(a.slot) - slotOrder(b.slot));
}

export function findEntry(
  entries: readonly PlanEntry[],
  dayIndex: number,
  slot: Slot,
): PlanEntry | undefined {
  return entries.find((e) => e.dayIndex === dayIndex && e.slot === slot);
}

function upsert(entries: readonly PlanEntry[], entry: PlanEntry): PlanEntry[] {
  return sortEntries([
    ...entries.filter((e) => !(e.dayIndex === entry.dayIndex && e.slot === entry.slot)),
    entry,
  ]);
}

function patch(
  entries: readonly PlanEntry[],
  dayIndex: number,
  slot: Slot,
  change: Partial<PlanEntry>,
): PlanEntry[] {
  return entries.map((e) => (e.dayIndex === dayIndex && e.slot === slot ? { ...e, ...change } : e));
}

/** A manual pick is locked so "re-optimise" keeps it. */
export function replaceRecipe(
  entries: readonly PlanEntry[],
  dayIndex: number,
  slot: Slot,
  recipeId: string,
  altChoices: Record<string, string>,
  locked = true,
): PlanEntry[] {
  const prev = findEntry(entries, dayIndex, slot);
  return upsert(entries, {
    dayIndex,
    slot,
    recipeId,
    skipped: false,
    servings: prev?.servings ?? 1,
    altChoices,
    locked,
  });
}

export function setServings(entries: readonly PlanEntry[], d: number, slot: Slot, servings: number): PlanEntry[] {
  return patch(entries, d, slot, { servings: Math.max(0.5, servings) });
}

export function toggleLock(entries: readonly PlanEntry[], d: number, slot: Slot): PlanEntry[] {
  const e = findEntry(entries, d, slot);
  return e ? patch(entries, d, slot, { locked: !e.locked }) : [...entries];
}

/** Choosing a "VAI" option is an explicit decision, so the entry is locked too. */
export function setAltChoice(
  entries: readonly PlanEntry[],
  d: number,
  slot: Slot,
  group: string,
  ingredientId: string,
  resolved: Record<string, string>,
): PlanEntry[] {
  const e = findEntry(entries, d, slot);
  if (!e) return [...entries];
  return patch(entries, d, slot, { altChoices: { ...resolved, ...e.altChoices, [group]: ingredientId }, locked: true });
}

/** "Eating out": no recipe, no ingredients, never filled by the generator. */
export function skipMeal(entries: readonly PlanEntry[], d: number, slot: Slot): PlanEntry[] {
  return upsert(entries, {
    dayIndex: d,
    slot,
    recipeId: null,
    skipped: true,
    servings: 1,
    altChoices: {},
    locked: false,
  });
}

/** Empty slot: removed entirely, so "re-optimise" fills it. */
export function clearMeal(entries: readonly PlanEntry[], d: number, slot: Slot): PlanEntry[] {
  return entries.filter((e) => !(e.dayIndex === d && e.slot === slot));
}

/** Restores a skipped/empty slot with the best valid recipe for it. */
export function restoreMeal(
  snap: PlanSnapshot,
  env: PlannerEnv,
  dayIndex: number,
  slot: Slot,
): EditOutcome<PlanEntry[]> {
  const ranked = rankAlternatives({
    days: snap.days,
    persons: snap.persons,
    recipes: env.recipes,
    ingredients: env.ingredients,
    pantry: env.pantry,
    weights: env.weights,
    entries: snap.entries,
    dayIndex,
    slot,
  });
  const best = ranked.find((a) => a.valid);
  if (!best) return { ok: false, error: "no_alternative" };
  return { ok: true, value: replaceRecipe(snap.entries, dayIndex, slot, best.recipeId, best.altChoices, false) };
}

/** Removes a day; later days shift up. */
export function removeDay(snap: PlanSnapshot, dayIndex: number): PlanSnapshot {
  if (snap.days <= 1) return snap;
  const entries = snap.entries
    .filter((e) => e.dayIndex !== dayIndex)
    .map((e) => (e.dayIndex > dayIndex ? { ...e, dayIndex: e.dayIndex - 1 } : e));
  return { ...snap, days: snap.days - 1, entries: sortEntries(entries) };
}

/** Adds a day at the end, filled by the generator around the existing entries. */
export function addDay(snap: PlanSnapshot, env: PlannerEnv, seed: number): EditOutcome<PlanSnapshot> {
  const days = snap.days + 1;
  const result = generatePlan({
    days,
    persons: snap.persons,
    recipes: env.recipes,
    ingredients: env.ingredients,
    pantry: env.pantry,
    weights: env.weights,
    locked: snap.entries,
    seed,
    iterations: 1500,
  });
  if (!result.ok) return { ok: false, error: result.error };
  const added = result.entries.filter((e) => e.dayIndex === days - 1);
  return { ok: true, value: { ...snap, days, entries: sortEntries([...snap.entries, ...added]) } };
}

/** Keeps locked and skipped entries, regenerates everything else (also fills empty slots). */
export function reoptimize(snap: PlanSnapshot, env: PlannerEnv, seed: number): EditOutcome<PlanSnapshot> {
  const fixed = snap.entries.filter((e) => e.locked || e.skipped);
  const result = generatePlan({
    days: snap.days,
    persons: snap.persons,
    recipes: env.recipes,
    ingredients: env.ingredients,
    pantry: env.pantry,
    weights: env.weights,
    locked: fixed,
    seed,
  });
  if (!result.ok) return { ok: false, error: result.error };
  const fixedKeys = new Set(fixed.map((e) => entryKey(e.dayIndex, e.slot)));
  const prevServings = new Map(snap.entries.map((e) => [entryKey(e.dayIndex, e.slot), e.servings]));
  const entries = result.entries.map((e) =>
    fixedKeys.has(entryKey(e.dayIndex, e.slot))
      ? e
      : { ...e, servings: prevServings.get(entryKey(e.dayIndex, e.slot)) ?? 1 },
  );
  return { ok: true, value: { ...snap, entries } };
}
