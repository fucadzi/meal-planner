import type { PlannerIngredient } from "@/lib/planner";
import type { CheckState, ShoppingItem } from "@/lib/shopping";

export interface Purchase {
  ingredientId: string;
  /** Base units bought. */
  quantity: number;
}

/**
 * What "Pabeigt iepirkšanos" puts into the pantry: every ticked item (packages × package size,
 * or the needed quantity when the size is unknown), plus ticked items the plan no longer needs.
 * Staples and "jau ir mājās" items are skipped.
 */
export function purchasesFromChecks(
  items: readonly ShoppingItem[],
  checks: readonly CheckState[],
  ingredients: ReadonlyMap<string, PlannerIngredient>,
): Purchase[] {
  const byId = new Map(items.map((i) => [i.ingredientId, i]));
  const out: Purchase[] = [];
  for (const c of checks) {
    if (!c.checked || c.haveAtHome) continue;
    const ing = ingredients.get(c.ingredientId);
    if (!ing || ing.isPantryStaple) continue;
    const item = byId.get(c.ingredientId);
    let quantity = 0;
    if (item) {
      quantity = item.packages !== null && item.packageSize !== null ? item.packages * item.packageSize : item.toBuy;
    } else if (c.checkedPackages !== null && ing.packageSize !== null) {
      quantity = c.checkedPackages * ing.packageSize;
    }
    if (quantity > 0) out.push({ ingredientId: c.ingredientId, quantity });
  }
  return out;
}
