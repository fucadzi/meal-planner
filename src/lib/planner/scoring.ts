import { buildCounts } from "./constraints";
import {
  slotOrder,
  type IngredientReport,
  type PantryStock,
  type PlanEntry,
  type PlannerIngredient,
  type PlannerRecipe,
  type PlannerRecipeIngredient,
  type ScoreReport,
  type ScoreWeights,
  type Slot,
} from "./types";

const EPS = 1e-9;

export interface SimContext {
  days: number;
  persons: number;
  recipes: ReadonlyMap<string, PlannerRecipe>;
  ingredients: ReadonlyMap<string, PlannerIngredient>;
  pantry: readonly PantryStock[];
  weights: ScoreWeights;
  /** recipeId -> recency-weighted use count in the user's previous plans. */
  history?: ReadonlyMap<string, number>;
}

export interface SimResult extends ScoreReport {
  /** "day:slot" -> altGroup -> chosen ingredientId (explicit choices + auto-resolved ones). */
  resolved: Map<string, Record<string, string>>;
}

export const entryKey = (dayIndex: number, slot: Slot): string => `${dayIndex}:${slot}`;

interface Lot {
  remaining: number;
  /** Normalisation base for waste fraction. */
  initial: number;
  /** First day the lot can no longer be used. */
  expiresDay: number;
  /** Short-lived purchased lot: leftovers at plan end count as waste. */
  perishable: boolean;
}

interface Stats {
  packages: number;
  bought: boolean;
}

/**
 * Walks the plan day by day, "buying" packages when no open lot can cover a need,
 * and measures leftovers that expire (or perishables left at plan end).
 */
export function simulate(ctx: SimContext, entries: readonly PlanEntry[]): SimResult {
  const { days, persons, recipes, ingredients, weights } = ctx;
  const lots = new Map<string, Lot[]>();
  const stats = new Map<string, Stats>();
  const resolved = new Map<string, Record<string, string>>();

  const lotsOf = (id: string): Lot[] => {
    let l = lots.get(id);
    if (!l) {
      l = [];
      lots.set(id, l);
    }
    return l;
  };
  const statsOf = (id: string): Stats => {
    let s = stats.get(id);
    if (!s) {
      s = { packages: 0, bought: false };
      stats.set(id, s);
    }
    return s;
  };

  for (const p of ctx.pantry) {
    const ing = ingredients.get(p.ingredientId);
    if (!ing || ing.isPantryStaple || p.quantity <= 0) continue;
    const expiresDay = p.expiresInDays ?? Infinity;
    if (expiresDay <= 0) continue; // already expired before the plan starts
    lotsOf(p.ingredientId).push({
      remaining: p.quantity,
      initial: ing.packageSize ?? p.quantity,
      expiresDay,
      perishable: false,
    });
  }

  const usableLots = (id: string, day: number): Lot[] =>
    lotsOf(id)
      .filter((l) => l.remaining > EPS && l.expiresDay > day)
      .sort((a, b) => a.expiresDay - b.expiresDay);

  const consume = (id: string, qty: number, day: number): void => {
    const ing = ingredients.get(id);
    if (!ing || ing.isPantryStaple || qty <= 0) return;
    let need = qty;
    for (const lot of usableLots(id, day)) {
      const take = Math.min(lot.remaining, need);
      lot.remaining -= take;
      need -= take;
      if (need <= EPS) return;
    }
    const st = statsOf(id);
    st.bought = true;
    const pkg = ing.packageSize;
    if (pkg === null || pkg <= 0) return;
    const packages = Math.ceil(need / pkg - EPS);
    st.packages += packages;
    const leftover = packages * pkg - need;
    if (leftover > EPS) {
      const shelf = ing.shelfLifeDaysOpened;
      lotsOf(id).push({
        remaining: leftover,
        initial: pkg,
        expiresDay: shelf === null ? Infinity : day + shelf,
        perishable: shelf !== null && shelf < 3,
      });
    }
  };

  /** Heuristic cost (lower = better) of covering `qty` right now, without side effects. */
  const previewCost = (id: string, qty: number, day: number): number => {
    const ing = ingredients.get(id);
    if (!ing || ing.isPantryStaple || qty <= 0) return 0;
    const available = usableLots(id, day).reduce((s, l) => s + l.remaining, 0);
    const rest = qty - available;
    if (rest <= EPS) return 0;
    const isNew = stats.get(id)?.bought ? 0 : 0.5;
    const pkg = ing.packageSize;
    if (pkg === null || pkg <= 0) return isNew;
    const packages = Math.ceil(rest / pkg - EPS);
    return packages + (packages * pkg - rest) / pkg + isNew;
  };

  const active = entries
    .filter(
      (e) =>
        !e.skipped &&
        e.recipeId !== null &&
        e.dayIndex >= 0 &&
        e.dayIndex < days &&
        recipes.has(e.recipeId),
    )
    .sort((a, b) => a.dayIndex - b.dayIndex || slotOrder(a.slot) - slotOrder(b.slot));

  for (const entry of active) {
    const recipe = recipes.get(entry.recipeId as string) as PlannerRecipe;
    const scale = entry.servings * persons;
    const groups = new Map<string, PlannerRecipeIngredient[]>();

    for (const ri of recipe.ingredients) {
      if (ri.isOptional) continue;
      if (ri.altGroup === null) {
        consume(ri.ingredientId, ri.quantity * scale, entry.dayIndex);
      } else {
        const g = groups.get(ri.altGroup) ?? [];
        g.push(ri);
        groups.set(ri.altGroup, g);
      }
    }

    const choices: Record<string, string> = {};
    for (const [group, options] of groups) {
      const explicit = entry.altChoices[group];
      let pick = options.find((o) => o.ingredientId === explicit);
      if (!pick) {
        let best = Infinity;
        for (const o of options) {
          const c = previewCost(o.ingredientId, o.quantity * scale, entry.dayIndex);
          if (c < best - EPS) {
            best = c;
            pick = o;
          }
        }
      }
      if (pick) {
        choices[group] = pick.ingredientId;
        consume(pick.ingredientId, pick.quantity * scale, entry.dayIndex);
      }
    }
    resolved.set(entryKey(entry.dayIndex, entry.slot), choices);
  }

  // --- waste ---
  const perIngredient: IngredientReport[] = [];
  let totalWaste = 0;
  let distinct = 0;
  const ids = new Set<string>([...lots.keys(), ...stats.keys()]);
  for (const id of ids) {
    let waste = 0;
    for (const lot of lots.get(id) ?? []) {
      if (lot.remaining <= EPS) continue;
      if (lot.expiresDay < days || lot.perishable) waste += lot.remaining / lot.initial;
    }
    const st = stats.get(id);
    if (st?.bought) distinct++;
    if (waste > 0 || (st?.packages ?? 0) > 0) {
      perIngredient.push({ ingredientId: id, packagesBought: st?.packages ?? 0, wasteFraction: waste });
    }
    totalWaste += waste;
  }

  // --- variety / batch cooking ---
  let adjacency = 0;
  for (const [recipeId, arr] of buildCounts(active, days)) {
    const batch = recipes.get(recipeId)?.batchCookable === true;
    for (let d = 0; d + 1 < days; d++) {
      if (arr[d] > 0 && arr[d + 1] > 0) {
        adjacency += batch ? weights.batchBonus : weights.adjacentRepeat;
      }
    }
  }

  // --- recently used recipes (across previous plans) ---
  let historyCost = 0;
  if (ctx.history && weights.historyPenalty !== 0) {
    for (const e of active) {
      historyCost += weights.historyPenalty * (ctx.history.get(e.recipeId as string) ?? 0);
    }
  }

  const total =
    weights.waste * totalWaste + weights.distinctIngredients * distinct + adjacency + historyCost;
  return { totalWaste, distinctIngredients: distinct, adjacency, total, perIngredient, resolved };
}
