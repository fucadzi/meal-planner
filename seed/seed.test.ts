import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseSeed } from "./schema";
import { buildSql } from "./build-seed";

const read = (f: string): unknown =>
  JSON.parse(readFileSync(path.join(__dirname, f), "utf8")) as unknown;

describe("seed data", () => {
  const data = parseSeed(read("ingredients.json"), read("recipes.json"));

  it("validates and resolves every ingredient and unit", () => {
    expect(data.recipes.length).toBeGreaterThan(0);
  });

  it("contains all recipes from Uztura_plans.txt", () => {
    const count = (slot: string, only?: boolean) =>
      data.recipes.filter((r) => r.slots.includes(slot as never) && (!only || r.slots.length === 1)).length;
    expect(count("breakfast")).toBe(13);
    expect(count("snack")).toBe(12);
    // 12 lunches + 11 dinners, beet soup shared -> 22 interchangeable recipes
    expect(data.recipes.filter((r) => r.slots.includes("lunch") && r.slots.includes("dinner"))).toHaveLength(22);
  });

  it("generates SQL for every recipe", () => {
    const sql = buildSql(data);
    expect(sql.match(/insert into recipes /g)).toHaveLength(data.recipes.length);
    expect(sql).toContain("commit;");
  });
});
