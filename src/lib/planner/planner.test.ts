import { describe, expect, it } from "vitest";
import {
  generatePlan,
  generateRandomPlan,
  rankAlternatives,
  simulate,
  validatePlan,
  type PlanEntry,
  type PlannerIngredient,
  type PlannerInput,
  type PlannerRecipe,
  type SimContext,
  DEFAULT_WEIGHTS,
} from "./index";
import { loadSeedPlannerData } from "./test-utils";

const { recipes, ingredients } = loadSeedPlannerData();
const recipeMap = new Map(recipes.map((r) => [r.id, r]));

const baseInput = (over: Partial<PlannerInput> = {}): PlannerInput => ({
  days: 7,
  persons: 1,
  recipes,
  ingredients,
  locked: [],
  pantry: [],
  seed: 1,
  iterations: 200,
  ...over,
});

const entry = (
  dayIndex: number,
  slot: PlanEntry["slot"],
  recipeId: string | null,
  over: Partial<PlanEntry> = {},
): PlanEntry => ({
  dayIndex,
  slot,
  recipeId,
  skipped: recipeId === null,
  servings: 1,
  altChoices: {},
  locked: false,
  ...over,
});

describe("generatePlan hard constraints", () => {
  for (const days of [1, 7, 14, 31]) {
    it(`holds for ${days} days across 100 seeds`, () => {
      for (let seed = 1; seed <= 100; seed++) {
        const res = generatePlan(baseInput({ days, seed, iterations: 60 }));
        expect(res.ok).toBe(true);
        if (!res.ok) return;
        expect(res.entries).toHaveLength(days * 4);
        expect(validatePlan({ days, entries: res.entries, recipes: recipeMap })).toEqual([]);
      }
    }, 120_000);
  }
});

describe("generatePlan behaviour", () => {
  it("keeps locked and skipped entries", () => {
    const locked: PlanEntry[] = [
      entry(0, "breakfast", "Banānu smūtijs", { locked: true, servings: 2 }),
      entry(1, "lunch", null, { locked: true }),
      entry(2, "dinner", "Biešu zupa", { locked: true }),
    ];
    const res = generatePlan(baseInput({ locked }));
    if (!res.ok) throw new Error("expected ok");
    const find = (d: number, s: PlanEntry["slot"]) =>
      res.entries.find((e) => e.dayIndex === d && e.slot === s);
    expect(find(0, "breakfast")).toMatchObject({ recipeId: "Banānu smūtijs", servings: 2, locked: true });
    expect(find(1, "lunch")).toMatchObject({ skipped: true, recipeId: null });
    expect(find(2, "dinner")?.recipeId).toBe("Biešu zupa");
    expect(res.entries).toHaveLength(28);
  });

  it("is deterministic for the same seed", () => {
    const a = generatePlan(baseInput({ days: 10, seed: 42, iterations: 500 }));
    const b = generatePlan(baseInput({ days: 10, seed: 42, iterations: 500 }));
    expect(a).toEqual(b);
  });

  it("beats random valid plans on average", () => {
    let smart = 0;
    let random = 0;
    const n = 8;
    for (let seed = 1; seed <= n; seed++) {
      const s = generatePlan(baseInput({ days: 7, seed, iterations: 1500 }));
      const r = generateRandomPlan(baseInput({ days: 7, seed }));
      if (!s.ok || !r.ok) throw new Error("expected ok");
      smart += s.report.total;
      random += r.report.total;
    }
    expect(smart / n).toBeLessThanOrEqual(random / n);
  });

  it("returns a typed error when there are too few recipes", () => {
    const onlyOneBreakfast = recipes.filter((r) => !r.slots.includes("breakfast")).concat(
      recipes.filter((r) => r.slots.includes("breakfast")).slice(0, 1),
    );
    const res = generatePlan(baseInput({ days: 14, recipes: onlyOneBreakfast }));
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.kind).toBe("unsatisfiable");
      if (res.error.kind === "unsatisfiable") {
        expect(res.error.slots).toContain("breakfast");
        expect(res.error.needed).toBeGreaterThan(res.error.available);
      }
    }
  });
});

describe("simulate", () => {
  const X: PlannerIngredient = { id: "x", name: "X", packageSize: 200, shelfLifeDaysOpened: 5, isPantryStaple: false };
  const R: PlannerRecipe = {
    id: "r",
    title: "R",
    slots: ["lunch"],
    batchCookable: false,
    ingredients: [{ ingredientId: "x", quantity: 150, isOptional: false, altGroup: null }],
  };
  const ctx = (pantry: SimContext["pantry"] = []): SimContext => ({
    days: 4,
    persons: 1,
    recipes: new Map([["r", R]]),
    ingredients: new Map([["x", X]]),
    pantry,
    weights: DEFAULT_WEIGHTS,
  });
  const plan = (servings: number): PlanEntry[] => [
    entry(0, "lunch", "r", { servings }),
    entry(3, "lunch", "r", { servings }),
  ];
  const packages = (r: ReturnType<typeof simulate>): number =>
    r.perIngredient.find((p) => p.ingredientId === "x")?.packagesBought ?? 0;

  it("counts packages and reuses open leftovers within shelf life", () => {
    const r = simulate(ctx(), plan(1));
    expect(packages(r)).toBe(2); // 150 -> leftover 50, then 150 needs another pack
  });

  it("servings change the quantity needed", () => {
    expect(packages(simulate(ctx(), plan(2)))).toBeGreaterThan(packages(simulate(ctx(), plan(1))));
  });

  it("pantry stock reduces purchases", () => {
    const r = simulate(ctx([{ ingredientId: "x", quantity: 300, expiresInDays: null }]), plan(1));
    expect(packages(r)).toBe(0);
    expect(r.totalWaste).toBe(0);
  });

  it("counts expiring pantry stock as waste if unused", () => {
    const unused = simulate(ctx([{ ingredientId: "x", quantity: 100, expiresInDays: 2 }]), [
      entry(3, "lunch", "r"),
    ]);
    expect(unused.totalWaste).toBeGreaterThan(0);
    const used = simulate(ctx([{ ingredientId: "x", quantity: 100, expiresInDays: 2 }]), [
      entry(0, "lunch", "r"),
    ]);
    expect(used.totalWaste).toBeLessThan(unused.totalWaste + 1e-9);
  });

  it("resolves VAI options toward already-bought ingredients", () => {
    const Y: PlannerIngredient = { id: "y", name: "Y", packageSize: 500, shelfLifeDaysOpened: 2, isPantryStaple: false };
    const A: PlannerRecipe = {
      id: "a", title: "A", slots: ["lunch"], batchCookable: false,
      ingredients: [{ ingredientId: "x", quantity: 100, isOptional: false, altGroup: null }],
    };
    const B: PlannerRecipe = {
      id: "b", title: "B", slots: ["dinner"], batchCookable: false,
      ingredients: [
        { ingredientId: "x", quantity: 50, isOptional: false, altGroup: "p" },
        { ingredientId: "y", quantity: 50, isOptional: false, altGroup: "p" },
      ],
    };
    const c: SimContext = {
      days: 2, persons: 1,
      recipes: new Map([["a", A], ["b", B]]),
      ingredients: new Map([["x", X], ["y", Y]]),
      pantry: [], weights: DEFAULT_WEIGHTS,
    };
    const r = simulate(c, [entry(0, "lunch", "a"), entry(0, "dinner", "b")]);
    expect(r.resolved.get("0:dinner")).toEqual({ p: "x" });
  });
});

describe("validatePlan", () => {
  const kinds = (entries: PlanEntry[], days = 10) =>
    validatePlan({ days, entries, recipes: recipeMap }).map((v) => v.kind);

  it("accepts a clean plan", () => {
    expect(kinds([entry(0, "breakfast", "Banānu smūtijs")])).toEqual([]);
  });

  it("flags 4 consecutive days", () => {
    const es = [0, 1, 2, 3].map((d) => entry(d, "breakfast", "Banānu smūtijs"));
    expect(kinds(es)).toContain("consecutive_days");
  });

  it("flags more than 3 uses in a 7-day window", () => {
    const es = [0, 2, 4, 6].map((d) => entry(d, "breakfast", "Banānu smūtijs"));
    expect(kinds(es)).toEqual(["window_limit"]);
  });

  it("flags same recipe twice on one day and wrong slot", () => {
    const es = [entry(0, "lunch", "Biešu zupa"), entry(0, "dinner", "Biešu zupa"), entry(1, "snack", "Biešu zupa")];
    const k = kinds(es);
    expect(k).toContain("same_day_repeat");
    expect(k).toContain("slot_mismatch");
  });

  it("ignores skipped entries", () => {
    const es = [0, 1, 2, 3].map((d) => entry(d, "breakfast", null));
    expect(kinds(es)).toEqual([]);
  });
});

describe("rankAlternatives", () => {
  it("lists every recipe for the slot, invalid ones last with a reason", () => {
    const entries = [0, 1, 2].map((d) => entry(d, "breakfast", "Banānu smūtijs"));
    entries.push(entry(3, "breakfast", "Biezpiena plācenīši"));
    const res = rankAlternatives({
      days: 7, persons: 1, recipes, ingredients, pantry: [], entries, dayIndex: 3, slot: "breakfast",
    });
    expect(res).toHaveLength(recipes.filter((r) => r.slots.includes("breakfast")).length);
    const smoothie = res.find((a) => a.recipeId === "Banānu smūtijs");
    expect(smoothie?.valid).toBe(false);
    expect(smoothie?.reason).toBe("window_limit"); // 3 in a row + 1 = also a 4th use in the window
    expect(res.find((a) => a.isCurrent)?.scoreDelta).toBeCloseTo(0);
    const firstInvalid = res.findIndex((a) => !a.valid);
    expect(res.slice(firstInvalid).every((a) => !a.valid)).toBe(true);
  });
});
