import { describe, expect, it } from "vitest";
import { ingredientInput, recipeInput } from "./schemas";

const uuid = "5f0c2a9e-3b1d-4c6e-8f7a-1b2c3d4e5f60";

const validRecipe = {
  id: null,
  title: "Tests",
  slots: ["lunch"],
  dish_type: "main",
  instructions: null,
  notes: null,
  prep_ahead: false,
  batch_cookable: false,
  is_active: true,
  ingredients: [
    { ingredient_id: uuid, quantity: 1, quantity_max: 2, unit: "g", is_optional: false, alt_group: null, estimated: false },
  ],
};

describe("recipeInput", () => {
  it("accepts a valid recipe", () => {
    expect(recipeInput.safeParse(validRecipe).success).toBe(true);
  });

  it("requires a title, a slot and an ingredient", () => {
    expect(recipeInput.safeParse({ ...validRecipe, title: " " }).success).toBe(false);
    expect(recipeInput.safeParse({ ...validRecipe, slots: [] }).success).toBe(false);
    expect(recipeInput.safeParse({ ...validRecipe, ingredients: [] }).success).toBe(false);
  });

  it("rejects max below min and NaN quantities", () => {
    const bad = { ...validRecipe.ingredients[0], quantity: 3, quantity_max: 2 };
    expect(recipeInput.safeParse({ ...validRecipe, ingredients: [bad] }).success).toBe(false);
    const nan = { ...validRecipe.ingredients[0], quantity: Number.NaN };
    expect(recipeInput.safeParse({ ...validRecipe, ingredients: [nan] }).success).toBe(false);
  });
});

describe("ingredientInput", () => {
  const valid = {
    id: null,
    name: "Piens",
    category: "dairy",
    base_unit: "ml",
    package_size: 1000,
    package_label: null,
    shelf_life_days_opened: 4,
    is_pantry_staple: false,
    units: [{ unit: "ēdamk.", to_base: 15 }],
  };

  it("accepts a valid ingredient", () => {
    expect(ingredientInput.safeParse(valid).success).toBe(true);
  });

  it("rejects duplicate units, the base unit as a unit, and non-positive sizes", () => {
    const dup = { ...valid, units: [valid.units[0], valid.units[0]] };
    expect(ingredientInput.safeParse(dup).success).toBe(false);
    expect(ingredientInput.safeParse({ ...valid, units: [{ unit: "ml", to_base: 1 }] }).success).toBe(false);
    expect(ingredientInput.safeParse({ ...valid, package_size: 0 }).success).toBe(false);
    expect(ingredientInput.safeParse({ ...valid, shelf_life_days_opened: 1.5 }).success).toBe(false);
  });
});
