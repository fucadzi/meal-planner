import { describe, expect, it } from "vitest";
import type { PlannerIngredient } from "@/lib/planner";
import type { CheckState, ShoppingItem } from "@/lib/shopping";
import { purchasesFromChecks } from "./purchases";
import { daysBetween, expiryStatus, toPantryStock, type PantryRow } from "./stock";

const ing = (id: string, extra: Partial<PlannerIngredient> = {}): PlannerIngredient => ({
  id,
  name: id,
  packageSize: 200,
  shelfLifeDaysOpened: 4,
  isPantryStaple: false,
  ...extra,
});
const ingredients = new Map([ing("a"), ing("salt", { isPantryStaple: true })].map((i) => [i.id, i]));

const row = (p: Partial<PantryRow>): PantryRow => ({
  id: "1",
  ingredientId: "a",
  quantity: 100,
  isOpened: false,
  expiresOn: null,
  updatedAt: "2026-12-01T10:00:00Z",
  ...p,
});

describe("toPantryStock", () => {
  it("computes days to expiry from the plan start", () => {
    const [s] = toPantryStock([row({ expiresOn: "2026-12-14" })], ingredients, "2026-12-11");
    expect(s.expiresInDays).toBe(3);
  });

  it("defaults opened items to update date + shelf life", () => {
    const [s] = toPantryStock([row({ isOpened: true })], ingredients, "2026-12-03");
    expect(s.expiresInDays).toBe(2); // 12-01 + 4 days = 12-05
  });

  it("keeps unopened items without expiry as non-expiring", () => {
    expect(toPantryStock([row({})], ingredients, "2026-12-03")[0].expiresInDays).toBeNull();
  });

  it("drops staples, unknown ingredients and empty rows", () => {
    const rows = [row({ ingredientId: "salt" }), row({ ingredientId: "zzz" }), row({ quantity: 0 })];
    expect(toPantryStock(rows, ingredients, "2026-12-03")).toEqual([]);
  });
});

describe("dates", () => {
  it("daysBetween ignores time of day", () => {
    expect(daysBetween("2026-12-01T23:00:00Z", "2026-12-04")).toBe(3);
  });
  it("classifies expiry", () => {
    expect(expiryStatus(null, "2026-12-01")).toBe("none");
    expect(expiryStatus("2026-11-30", "2026-12-01")).toBe("expired");
    expect(expiryStatus("2026-12-03", "2026-12-01")).toBe("soon");
    expect(expiryStatus("2026-12-20", "2026-12-01")).toBe("ok");
  });
});

describe("purchasesFromChecks", () => {
  const item = (p: Partial<ShoppingItem>): ShoppingItem => ({
    ingredientId: "a",
    name: "a",
    category: "dairy",
    unit: "g",
    isStaple: false,
    needed: 300,
    fromPantry: 0,
    toBuy: 300,
    packageSize: 200,
    packageLabel: null,
    packages: 2,
    leftover: 100,
    ...p,
  });
  const check = (p: Partial<CheckState>): CheckState => ({
    ingredientId: "a",
    checked: true,
    checkedPackages: 2,
    haveAtHome: false,
    ...p,
  });

  it("adds full packages for ticked items", () => {
    expect(purchasesFromChecks([item({})], [check({})], ingredients)).toEqual([{ ingredientId: "a", quantity: 400 }]);
  });
  it("ignores unticked, at-home and staple items", () => {
    expect(purchasesFromChecks([item({})], [check({ checked: false })], ingredients)).toEqual([]);
    expect(purchasesFromChecks([item({})], [check({ haveAtHome: true })], ingredients)).toEqual([]);
    expect(purchasesFromChecks([], [check({ ingredientId: "salt" })], ingredients)).toEqual([]);
  });
  it("includes ticked items that are no longer needed", () => {
    expect(purchasesFromChecks([], [check({ checkedPackages: 1 })], ingredients)).toEqual([
      { ingredientId: "a", quantity: 200 },
    ]);
  });
  it("uses the needed quantity when the package size is unknown", () => {
    const out = purchasesFromChecks([item({ packages: null, packageSize: null, toBuy: 150 })], [check({})], ingredients);
    expect(out).toEqual([{ ingredientId: "a", quantity: 150 }]);
  });
});
