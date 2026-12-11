import { lv } from "@/messages/lv";
import type { ShoppingDiff } from "./diff";
import type { ShoppingItem } from "./aggregate";

const dec = (n: number, digits: number): string =>
  String(Math.round(n * 10 ** digits) / 10 ** digits).replace(".", ",");

export function formatQty(qty: number, unit: string): string {
  const label = (lv.baseUnits as Record<string, string>)[unit] ?? unit;
  const n = unit === "pcs" ? dec(qty, 1) : dec(qty, 0);
  return `${n} ${label}`;
}

export function formatPackages(n: number): string {
  return `${dec(n, 0)} ${lv.shopping.packagesShort}`;
}

/** "Mocarella — 2 iepak." / "Piens — 300 ml". */
export function formatAmount(item: ShoppingItem): string {
  if (item.packages !== null) return formatPackages(item.packages);
  return formatQty(item.toBuy, item.unit);
}

/** Toast text: "+1 avokado, −1 iepak. mocarellas" */
export function formatDiff(changes: readonly ShoppingDiff[], max = 4): string {
  const parts = changes.slice(0, max).map((c) => {
    const sign = (c.deltaPackages ?? c.deltaQty) >= 0 ? "+" : "−";
    if (c.deltaPackages !== null) {
      const n = dec(Math.abs(c.deltaPackages), 0);
      return `${sign}${n} ${lv.shopping.packagesShort} ${c.name}`;
    }
    return `${sign}${formatQty(Math.abs(c.deltaQty), c.unit)} ${c.name}`;
  });
  if (changes.length > max) parts.push(`+${changes.length - max}`);
  return parts.join(", ");
}
