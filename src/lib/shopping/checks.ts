import type { ShoppingItem } from "./aggregate";

export interface CheckState {
  ingredientId: string;
  checked: boolean;
  checkedPackages: number | null;
  haveAtHome: boolean;
}

export interface ShoppingRow {
  item: ShoppingItem;
  checked: boolean;
  haveAtHome: boolean;
  /** Packages needed beyond what was ticked; > 0 shows a "+N vēl" badge. */
  extraPackages: number;
}

export interface Reconciled {
  rows: ShoppingRow[];
  /** Ticked items the plan no longer needs (already bought). */
  noLongerNeeded: CheckState[];
}

/**
 * Merges the computed list with the persisted ticks. A ticked item whose need grew stays
 * ticked and reports how many packages are still missing; a ticked item that vanished is
 * returned separately instead of being dropped.
 */
export function reconcile(items: readonly ShoppingItem[], checks: readonly CheckState[]): Reconciled {
  const byId = new Map(checks.map((c) => [c.ingredientId, c]));
  const itemIds = new Set(items.map((i) => i.ingredientId));

  const rows = items.map((item): ShoppingRow => {
    const c = byId.get(item.ingredientId);
    const checked = c?.checked ?? false;
    const extra =
      checked && item.packages !== null && c?.checkedPackages != null
        ? Math.max(0, item.packages - c.checkedPackages)
        : 0;
    return { item, checked, haveAtHome: c?.haveAtHome ?? false, extraPackages: extra };
  });

  const noLongerNeeded = checks.filter((c) => c.checked && !itemIds.has(c.ingredientId));
  return { rows, noLongerNeeded };
}
