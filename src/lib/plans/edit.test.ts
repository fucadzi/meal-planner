import { describe, expect, it } from "vitest";
import {
  generatePlan,
  validatePlan,
  weightsFromVariety,
  type PlanEntry,
} from "@/lib/planner";
import { loadSeedPlannerData } from "@/lib/planner/test-utils";
import {
  addDay,
  clearMeal,
  findEntry,
  removeDay,
  reoptimize,
  replaceRecipe,
  restoreMeal,
  setAltChoice,
  skipMeal,
  type PlanSnapshot,
  type PlannerEnv,
} from "./edit";

const { recipes, ingredients } = loadSeedPlannerData();
const recipeMap = new Map(recipes.map((r) => [r.id, r]));
const env: PlannerEnv = { recipes, ingredients, pantry: [] };

function makeSnap(days = 7): PlanSnapshot {
  const res = generatePlan({ days, persons: 1, recipes, ingredients, locked: [], pantry: [], seed: 5, iterations: 100 });
  if (!res.ok) throw new Error("setup failed");
  return { days, persons: 1, startDate: "2026-12-14", entries: res.entries };
}

const valid = (s: PlanSnapshot) => validatePlan({ days: s.days, entries: s.entries, recipes: recipeMap });

describe("weightsFromVariety", () => {
  it("trades waste weight for variety weight", () => {
    const a = weightsFromVariety(0);
    const b = weightsFromVariety(1);
    expect(a.waste).toBeGreaterThan(b.waste);
    expect(a.adjacentRepeat).toBeLessThan(b.adjacentRepeat);
    expect(weightsFromVariety(Number.NaN).waste).toBe(a.waste);
  });
});

describe("plan edits", () => {
  it("replaceRecipe locks the pick and keeps servings", () => {
    const snap = makeSnap();
    const e0 = findEntry(snap.entries, 0, "breakfast")!;
    const withServings = snap.entries.map((e) => (e === e0 ? { ...e, servings: 2 } : e));
    const out = replaceRecipe(withServings, 0, "breakfast", "Banānu smūtijs", {});
    expect(findEntry(out, 0, "breakfast")).toMatchObject({
      recipeId: "Banānu smūtijs",
      locked: true,
      servings: 2,
      skipped: false,
    });
    expect(out).toHaveLength(snap.entries.length);
  });

  it("skip and clear change the entry; restore fills it with a valid recipe", () => {
    const snap = makeSnap();
    const skipped = skipMeal(snap.entries, 1, "lunch");
    expect(findEntry(skipped, 1, "lunch")).toMatchObject({ skipped: true, recipeId: null });
    const cleared = clearMeal(skipped, 1, "lunch");
    expect(findEntry(cleared, 1, "lunch")).toBeUndefined();

    const restored = restoreMeal({ ...snap, entries: skipped }, env, 1, "lunch");
    expect(restored.ok).toBe(true);
    if (restored.ok) {
      expect(findEntry(restored.value, 1, "lunch")?.skipped).toBe(false);
      expect(valid({ ...snap, entries: restored.value })).toEqual([]);
    }
  });

  it("setAltChoice records the choice and locks", () => {
    const snap = makeSnap();
    const out = setAltChoice(snap.entries, 0, "lunch", "protein", "lasis", { protein: "vistas_fileja" });
    expect(findEntry(out, 0, "lunch")).toMatchObject({ locked: true, altChoices: { protein: "lasis" } });
  });

  it("removeDay shifts later days and shortens the plan", () => {
    const snap = makeSnap();
    const day2 = snap.entries.filter((e) => e.dayIndex === 2).map((e) => e.recipeId);
    const out = removeDay(snap, 1);
    expect(out.days).toBe(6);
    expect(out.entries).toHaveLength(24);
    expect(out.entries.filter((e) => e.dayIndex === 1).map((e) => e.recipeId)).toEqual(day2);
    expect(Math.max(...out.entries.map((e) => e.dayIndex))).toBe(5);
    expect(valid(out)).toEqual([]);
  });

  it("removeDay never goes below one day", () => {
    const snap = makeSnap(1);
    expect(removeDay(snap, 0).days).toBe(1);
  });

  it("addDay fills only the new day and keeps constraints", () => {
    const snap = makeSnap();
    const out = addDay(snap, env, 11);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.value.days).toBe(8);
    expect(out.value.entries).toHaveLength(32);
    expect(out.value.entries.slice(0, 28)).toEqual(snap.entries);
    expect(valid(out.value)).toEqual([]);
  });

  it("reoptimize keeps locked and skipped entries and servings", () => {
    let snap = makeSnap();
    snap = { ...snap, entries: replaceRecipe(snap.entries, 0, "breakfast", "Banānu smūtijs", {}) };
    snap = { ...snap, entries: skipMeal(snap.entries, 2, "dinner") };
    snap = {
      ...snap,
      entries: snap.entries.map((e): PlanEntry => (e.dayIndex === 3 && e.slot === "snack" ? { ...e, servings: 2 } : e)),
    };
    const out = reoptimize(snap, env, 99);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(findEntry(out.value.entries, 0, "breakfast")).toMatchObject({ recipeId: "Banānu smūtijs", locked: true });
    expect(findEntry(out.value.entries, 2, "dinner")).toMatchObject({ skipped: true });
    expect(findEntry(out.value.entries, 3, "snack")?.servings).toBe(2);
    expect(out.value.entries).toHaveLength(28);
    expect(valid(out.value)).toEqual([]);
  });

  it("reoptimize fills cleared slots", () => {
    const snap = makeSnap();
    const cleared = { ...snap, entries: clearMeal(snap.entries, 4, "breakfast") };
    const out = reoptimize(cleared, env, 3);
    expect(out.ok && findEntry(out.value.entries, 4, "breakfast")?.recipeId).toBeTruthy();
  });
});
