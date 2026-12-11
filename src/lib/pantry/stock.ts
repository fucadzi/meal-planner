import type { PantryStock, PlannerIngredient } from "@/lib/planner";

export interface PantryRow {
  id: string;
  ingredientId: string;
  quantity: number;
  isOpened: boolean;
  /** ISO date (YYYY-MM-DD) or null. */
  expiresOn: string | null;
  /** ISO date or timestamp of the last change. */
  updatedAt: string;
}

const DAY_MS = 86_400_000;

const toUtcDay = (iso: string): number => {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};

/** Whole days from `from` to `to` (ISO dates). */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtcDay(to) - toUtcDay(from)) / DAY_MS);
}

/**
 * Effective expiry date: the explicit one, else for opened items
 * the last-update date + shelf life after opening, else none.
 */
export function effectiveExpiry(row: PantryRow, ingredient: PlannerIngredient | undefined): string | null {
  if (row.expiresOn) return row.expiresOn;
  if (row.isOpened && ingredient?.shelfLifeDaysOpened != null) {
    const t = toUtcDay(row.updatedAt) + ingredient.shelfLifeDaysOpened * DAY_MS;
    return new Date(t).toISOString().slice(0, 10);
  }
  return null;
}

/**
 * Converts pantry rows to planner stock relative to the plan's start date.
 * Staples and unknown ingredients are dropped; expiresInDays <= 0 means already expired.
 */
export function toPantryStock(
  rows: readonly PantryRow[],
  ingredients: ReadonlyMap<string, PlannerIngredient>,
  startDate: string,
): PantryStock[] {
  const out: PantryStock[] = [];
  for (const row of rows) {
    const ing = ingredients.get(row.ingredientId);
    if (!ing || ing.isPantryStaple || row.quantity <= 0) continue;
    const expiry = effectiveExpiry(row, ing);
    out.push({
      ingredientId: row.ingredientId,
      quantity: row.quantity,
      expiresInDays: expiry === null ? null : daysBetween(startDate, expiry),
    });
  }
  return out;
}

export type ExpiryStatus = "expired" | "soon" | "ok" | "none";

export function expiryStatus(expiry: string | null, today: string, soonDays = 3): ExpiryStatus {
  if (expiry === null) return "none";
  const left = daysBetween(today, expiry);
  if (left < 0) return "expired";
  return left <= soonDays ? "soon" : "ok";
}
