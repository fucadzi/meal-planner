import { lv } from "@/messages/lv";
import { categoryRank, type ShoppingItem } from "./aggregate";
import { formatQty } from "./format";

export interface ExtraItem {
  id: string;
  label: string;
  quantity: number | null;
  unit: string | null;
  checked: boolean;
}

/** Plain-text list for pasting into a messenger or notes app. Staples and at-home items are omitted. */
export function toText(
  items: readonly ShoppingItem[],
  extras: readonly ExtraItem[],
  haveAtHome: ReadonlySet<string> = new Set(),
): string {
  const lines: string[] = [];
  let category: string | null = null;
  const shown = items
    .filter((i) => !i.isStaple && !haveAtHome.has(i.ingredientId) && (i.packages !== null || i.toBuy > 0))
    .sort((a, b) => categoryRank(a.category) - categoryRank(b.category));
  for (const item of shown) {
    if (item.category !== category) {
      category = item.category;
      if (lines.length > 0) lines.push("");
      lines.push((lv.categories as Record<string, string>)[category] ?? category);
    }
    lines.push(`- ${item.name}: ${formatQty(item.toBuy > 0 ? item.toBuy : item.needed, item.unit)}`);
  }
  const open = extras.filter((e) => !e.checked);
  if (open.length > 0) {
    if (lines.length > 0) lines.push("");
    lines.push(lv.shopping.others);
    for (const e of open) {
      const qty = e.quantity !== null && e.unit ? ` ${formatQty(e.quantity, e.unit)}` : "";
      lines.push(`- ${e.label}${qty}`);
    }
  }
  return lines.join("\n");
}
