import { describe, expect, it } from "vitest";
import type { PlanEntry, PlannerIngredient, PlannerRecipe } from "@/lib/planner";
import { aggregate, type IngredientMeta, type ShoppingItem } from "./aggregate";
import { reconcile } from "./checks";
import { diff } from "./diff";
import { formatDiff } from "./format";
import { toText } from "./text";

const ing = (id: string, packageSize: number | null, extra: Partial<PlannerIngredient> = {}): PlannerIngredient => ({
  id,
  name: id,
  packageSize,
  shelfLifeDaysOpened: 5,
  isPantryStaple: false,
  ...extra,
});
const ingredients = new Map(
  [
    ing("moz", 250),
    ing("avo", 1),
    ing("milk", null),
    ing("salt", 500, { isPantryStaple: true }),
    ing("chicken", 400),
    ing("tofu", 200),
  ].map((i) => [i.id, i]),
);
const meta = new Map<string, IngredientMeta>(
  [...ingredients.keys()].map((id) => [
    id,
    { category: id === "moz" ? "dairy" : "vegetables", baseUnit: id === "avo" ? "pcs" : "g", packageLabel: null },
  ]),
);

const recipe = (id: string, rows: PlannerRecipe["ingredients"]): PlannerRecipe => ({
  id,
  title: id,
  slots: ["lunch", "dinner"],
  batchCookable: false,
  ingredients: rows,
});
const row = (ingredientId: string, quantity: number, altGroup: string | null = null, isOptional = false) => ({
  ingredientId,
  quantity,
  isOptional,
  altGroup,
});

const recipes = new Map(
  [
    recipe("r1", [row("moz", 100), row("avo", 1), row("salt", 5)]),
    recipe("r2", [row("moz", 80), row("milk", 100, null, true)]),
    recipe("r3", [row("chicken", 150, "protein"), row("tofu", 150, "protein")]),
  ].map((r) => [r.id, r]),
);

const entry = (dayIndex: number, recipeId: string | null, p: Partial<PlanEntry> = {}): PlanEntry => ({
  dayIndex,
  slot: "lunch",
  recipeId,
  skipped: false,
  servings: 1,
  altChoices: {},
  locked: false,
  ...p,
});

const base = { days: 3, persons: 2, recipes, ingredients, meta };
const find = (items: ShoppingItem[], id: string) => items.find((i) => i.ingredientId === id);

describe("aggregate", () => {
  const entries = [entry(0, "r1"), entry(1, "r2", { servings: 1.5 }), entry(2, "r1", { skipped: true, recipeId: null })];

  it("sums servings × persons and ignores skipped and optional", () => {
    const items = aggregate({ ...base, entries });
    expect(find(items, "moz")?.needed).toBeCloseTo(100 * 2 + 80 * 3);
    expect(find(items, "avo")?.needed).toBeCloseTo(2);
    expect(find(items, "milk")).toBeUndefined();
  });

  it("counts packages and leftovers", () => {
    const moz = find(aggregate({ ...base, entries }), "moz");
    expect(moz?.packages).toBe(2);
    expect(moz?.leftover).toBeCloseTo(60);
    expect(find(aggregate({ ...base, entries }), "avo")?.packages).toBe(2);
  });

  it("marks staples without packages", () => {
    const salt = find(aggregate({ ...base, entries }), "salt");
    expect(salt?.isStaple).toBe(true);
    expect(salt?.packages).toBeNull();
  });

  it("subtracts food at home before counting packages", () => {
    const items = aggregate({
      ...base,
      entries,
      pantry: [{ ingredientId: "moz", quantity: 300, expiresInDays: null }],
    });
    const moz = find(items, "moz");
    expect(moz?.fromPantry).toBeCloseTo(300);
    expect(moz?.toBuy).toBeCloseTo(140);
    expect(moz?.packages).toBe(1);
  });

  it("lists only the chosen option of a VAI group", () => {
    const items = aggregate({ ...base, entries: [entry(0, "r3", { altChoices: { protein: "tofu" } })] });
    expect(find(items, "tofu")).toBeDefined();
    expect(find(items, "chicken")).toBeUndefined();
  });

  it("orders by aisle", () => {
    const items = aggregate({ ...base, entries });
    expect(items.map((i) => i.category)).toEqual([...items.map((i) => i.category)].sort((a, b) => (a === b ? 0 : a === "vegetables" ? -1 : 1)));
  });
});

describe("diff", () => {
  it("reports added, removed and changed packages", () => {
    const before = aggregate({ ...base, entries: [entry(0, "r1"), entry(1, "r2")] });
    const after = aggregate({ ...base, entries: [entry(0, "r1"), entry(1, "r2", { servings: 3 })] });
    const d = diff(before, after);
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ ingredientId: "moz", kind: "changed" });

    const removed = diff(before, aggregate({ ...base, entries: [entry(1, "r2")] }));
    expect(removed.find((c) => c.ingredientId === "avo")).toMatchObject({ kind: "removed", deltaPackages: -2 });

    const added = diff(aggregate({ ...base, entries: [entry(1, "r2")] }), before);
    expect(added.find((c) => c.ingredientId === "avo")).toMatchObject({ kind: "added", deltaPackages: 2 });
  });

  it("formats a toast", () => {
    const before = aggregate({ ...base, entries: [entry(0, "r1")] });
    const after = aggregate({ ...base, entries: [entry(1, "r2")] });
    const text = formatDiff(diff(before, after));
    expect(text).toContain("−2 iepak. avo");
  });
});

describe("reconcile", () => {
  const items = aggregate({ ...base, entries: [entry(0, "r1"), entry(1, "r2", { servings: 1.5 })] });

  it("shows how many packages are missing for a ticked item whose need grew", () => {
    const { rows } = reconcile(items, [
      { ingredientId: "moz", checked: true, checkedPackages: 1, haveAtHome: false },
    ]);
    expect(rows.find((r) => r.item.ingredientId === "moz")).toMatchObject({ checked: true, extraPackages: 1 });
  });

  it("keeps ticked items that are no longer needed", () => {
    const { noLongerNeeded } = reconcile(items, [
      { ingredientId: "tofu", checked: true, checkedPackages: 1, haveAtHome: false },
    ]);
    expect(noLongerNeeded.map((c) => c.ingredientId)).toEqual(["tofu"]);
  });
});

describe("toText", () => {
  it("includes items, extras, skips staples and at-home items", () => {
    const items = aggregate({ ...base, entries: [entry(0, "r1")] });
    const text = toText(items, [{ id: "1", label: "Kafija", quantity: null, unit: null, checked: false }], new Set(["avo"]));
    expect(text).toContain("moz: 1 iepak.");
    expect(text).toContain("Kafija");
    expect(text).not.toContain("salt");
    expect(text).not.toContain("avo");
  });
});
