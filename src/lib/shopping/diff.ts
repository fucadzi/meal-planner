import type { ShoppingItem } from "./aggregate";

export interface ShoppingDiff {
  ingredientId: string;
  name: string;
  kind: "added" | "removed" | "changed";
  unit: string;
  /** Change in packages (after − before); null when the item has no package model. */
  deltaPackages: number | null;
  /** Change in quantity to buy, base units. */
  deltaQty: number;
}

const EPS = 1e-6;

/** What changed on the (non-staple) shopping list between two plan versions. */
export function diff(before: readonly ShoppingItem[], after: readonly ShoppingItem[]): ShoppingDiff[] {
  const b = new Map(before.filter((i) => !i.isStaple).map((i) => [i.ingredientId, i]));
  const a = new Map(after.filter((i) => !i.isStaple).map((i) => [i.ingredientId, i]));
  const out: ShoppingDiff[] = [];

  for (const [id, item] of a) {
    const prev = b.get(id);
    const packagesAfter = item.packages;
    const packagesBefore = prev?.packages ?? (prev ? null : 0);
    const deltaPackages =
      packagesAfter === null || packagesBefore === null ? null : packagesAfter - packagesBefore;
    const deltaQty = item.toBuy - (prev?.toBuy ?? 0);
    const changed =
      deltaPackages !== null ? Math.abs(deltaPackages) > EPS : Math.abs(deltaQty) > EPS;
    if (!prev) {
      out.push({ ingredientId: id, name: item.name, kind: "added", unit: item.unit, deltaPackages, deltaQty });
    } else if (changed) {
      out.push({ ingredientId: id, name: item.name, kind: "changed", unit: item.unit, deltaPackages, deltaQty });
    }
  }
  for (const [id, item] of b) {
    if (a.has(id)) continue;
    out.push({
      ingredientId: id,
      name: item.name,
      kind: "removed",
      unit: item.unit,
      deltaPackages: item.packages === null ? null : -item.packages,
      deltaQty: -item.toBuy,
    });
  }
  return out.sort((x, y) => x.name.localeCompare(y.name, "lv"));
}
