import {
  bump,
  buildCounts,
  recipeCountViolations,
  placementViolation,
  type UsageCounts,
} from "./constraints";
import { entryKey, simulate, type SimContext } from "./scoring";
import {
  DEFAULT_WEIGHTS,
  SLOTS,
  slotOrder,
  type PantryStock,
  type PlanEntry,
  type PlannerIngredient,
  type PlannerRecipe,
  type ScoreReport,
  type ScoreWeights,
  type Slot,
} from "./types";

export interface PlannerInput {
  days: number;
  persons: number;
  /** Active recipes only (caller removes excluded/disabled ones). */
  recipes: PlannerRecipe[];
  ingredients: Map<string, PlannerIngredient>;
  /** Entries to keep untouched (locked picks, skipped meals, custom servings). */
  locked: PlanEntry[];
  /** Recipe ids that should appear at least once (placed unlocked). */
  required?: string[];
  pantry: PantryStock[];
  /** Deterministic randomness: same seed => same plan. */
  seed?: number;
  weights?: Partial<ScoreWeights>;
  /** recipeId -> recency-weighted use count in previous plans (discourages repeats). */
  history?: Map<string, number>;
  /** Local-search iterations (default 3000). */
  iterations?: number;
}

export type PlannerError =
  | { kind: "unsatisfiable"; slots: Slot[]; needed: number; available: number }
  | { kind: "dead_end"; dayIndex: number; slot: Slot };

export type GenerateResult =
  | { ok: true; entries: PlanEntry[]; report: ScoreReport }
  | { ok: false; error: PlannerError };

interface Position {
  dayIndex: number;
  slot: Slot;
}

export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(arr: T[], rng: () => number): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

/** Upper bound on uses of one recipe in `days` days under the 7-day window rule. */
function capacity(days: number): number {
  return 3 * Math.floor(days / 7) + Math.min(3, days % 7);
}

const makeEntry = (pos: Position, recipeId: string): PlanEntry => ({
  dayIndex: pos.dayIndex,
  slot: pos.slot,
  recipeId,
  skipped: false,
  servings: 1,
  altChoices: {},
  locked: false,
});

function buildContext(input: PlannerInput): SimContext {
  return {
    days: input.days,
    persons: input.persons,
    recipes: new Map(input.recipes.map((r) => [r.id, r])),
    ingredients: input.ingredients,
    pantry: input.pantry,
    weights: { ...DEFAULT_WEIGHTS, ...input.weights },
    history: input.history,
  };
}

function splitPositions(input: PlannerInput): {
  fixed: PlanEntry[];
  free: Position[];
  pinned: PlanEntry[];
} {
  const fixed = input.locked.filter((e) => e.dayIndex >= 0 && e.dayIndex < input.days);
  const taken = new Set(fixed.map((e) => entryKey(e.dayIndex, e.slot)));
  let free: Position[] = [];
  for (let d = 0; d < input.days; d++) {
    for (const slot of SLOTS) {
      if (!taken.has(entryKey(d, slot))) free.push({ dayIndex: d, slot });
    }
  }

  // Required recipes: pin each to a random free position (unlocked, so they stay editable).
  const pinned: PlanEntry[] = [];
  const required = (input.required ?? []).filter((id) => !fixed.some((e) => e.recipeId === id));
  if (required.length > 0) {
    const rng = createRng((input.seed ?? 1) ^ 0x51ed270b);
    const counts = buildCounts(fixed, input.days);
    const byId = new Map(input.recipes.map((r) => [r.id, r]));
    for (const id of required) {
      const recipe = byId.get(id);
      if (!recipe) continue;
      const options = free.filter(
        (p) => recipe.slots.includes(p.slot) && placementViolation(counts, input.days, id, p.dayIndex) === null,
      );
      if (options.length === 0) continue;
      const pos = options[Math.floor(rng() * options.length)];
      const entry = makeEntry(pos, id);
      pinned.push(entry);
      bump(counts, id, pos.dayIndex, input.days, 1);
      free = free.filter((p) => p !== pos);
    }
  }
  return { fixed: [...fixed, ...pinned], free, pinned };
}

/** Hall-style necessary condition: enough recipe capacity for every group of slots. */
function checkFeasible(input: PlannerInput, free: Position[]): PlannerError | null {
  const cap = capacity(input.days);
  for (let mask = 1; mask < 1 << SLOTS.length; mask++) {
    const group = SLOTS.filter((_, i) => (mask & (1 << i)) !== 0);
    const needed = free.filter((p) => group.includes(p.slot)).length;
    if (needed === 0) continue;
    const eligible = input.recipes.filter((r) => r.slots.some((s) => group.includes(s))).length;
    const available = eligible * cap;
    if (needed > available) return { kind: "unsatisfiable", slots: [...group], needed, available };
  }
  return null;
}

type Constructed = { ok: true; generated: PlanEntry[] } | { ok: false; at: Position };

function construct(
  ctx: SimContext,
  fixed: PlanEntry[],
  free: Position[],
  bySlot: Record<Slot, PlannerRecipe[]>,
  rng: () => number,
  scored: boolean,
): Constructed {
  const entries = [...fixed];
  const counts = buildCounts(fixed, ctx.days);
  const generated: PlanEntry[] = [];

  for (const pos of free) {
    const cands = bySlot[pos.slot].filter(
      (r) => placementViolation(counts, ctx.days, r.id, pos.dayIndex) === null,
    );
    if (cands.length === 0) return { ok: false, at: pos };
    shuffle(cands, rng);

    let pick = cands[0];
    if (scored && cands.length > 1) {
      let best = Infinity;
      for (const c of cands) {
        entries.push(makeEntry(pos, c.id));
        const s = simulate(ctx, entries).total;
        entries.pop();
        if (s < best - 1e-9) {
          best = s;
          pick = c;
        }
      }
    }
    const e = makeEntry(pos, pick.id);
    entries.push(e);
    generated.push(e);
    bump(counts, pick.id, pos.dayIndex, ctx.days, 1);
  }
  return { ok: true, generated };
}

function groupBySlot(recipes: PlannerRecipe[]): Record<Slot, PlannerRecipe[]> {
  const out: Record<Slot, PlannerRecipe[]> = { breakfast: [], lunch: [], dinner: [], snack: [] };
  for (const r of recipes) for (const s of r.slots) out[s].push(r);
  return out;
}

function finalize(
  ctx: SimContext,
  fixed: PlanEntry[],
  generated: PlanEntry[],
  pinned: PlanEntry[] = [],
): { entries: PlanEntry[]; report: ScoreReport } {
  const all = [...fixed, ...generated];
  const sim = simulate(ctx, all);
  for (const e of [...generated, ...pinned]) {
    e.altChoices = sim.resolved.get(entryKey(e.dayIndex, e.slot)) ?? {};
  }
  const entries = all.sort((a, b) => a.dayIndex - b.dayIndex || slotOrder(a.slot) - slotOrder(b.slot));
  const { resolved: _resolved, ...report } = sim;
  void _resolved;
  return { entries, report };
}

/** Random valid plan (no scoring). Used as a baseline in tests. */
export function generateRandomPlan(input: PlannerInput): GenerateResult {
  const ctx = buildContext(input);
  const { fixed, free, pinned } = splitPositions(input);
  const bySlot = groupBySlot(input.recipes);
  const rng = createRng(input.seed ?? 1);
  for (let attempt = 0; attempt < 5; attempt++) {
    const built = construct(ctx, fixed, free, bySlot, rng, false);
    if (built.ok) return { ok: true, ...finalize(ctx, fixed, built.generated, pinned) };
  }
  return { ok: false, error: { kind: "dead_end", dayIndex: 0, slot: "breakfast" } };
}

export function generatePlan(input: PlannerInput): GenerateResult {
  const ctx = buildContext(input);
  const { days } = ctx;
  const { fixed, free, pinned } = splitPositions(input);

  const infeasible = checkFeasible(input, free);
  if (infeasible) return { ok: false, error: infeasible };

  const bySlot = groupBySlot(input.recipes);
  const seed = input.seed ?? 1;

  // 1. greedy construction (retry with other tie-breaks if it dead-ends)
  let generated: PlanEntry[] | null = null;
  let failedAt: Position = free[0] ?? { dayIndex: 0, slot: "breakfast" };
  for (let attempt = 0; attempt < 5 && generated === null; attempt++) {
    const built = construct(ctx, fixed, free, bySlot, createRng(seed + attempt * 7919), true);
    if (built.ok) generated = built.generated;
    else failedAt = built.at;
  }
  if (generated === null) {
    return { ok: false, error: { kind: "dead_end", dayIndex: failedAt.dayIndex, slot: failedAt.slot } };
  }

  // 2. local search (simulated annealing)
  const iterations = input.iterations ?? 3000;
  if (generated.length > 0 && iterations > 0) {
    const rng = createRng(seed ^ 0x9e3779b9);
    const counts: UsageCounts = buildCounts([...fixed, ...generated], days);
    const evaluate = (): number => simulate(ctx, [...fixed, ...generated]).total;
    const valid = (...ids: (string | null)[]): boolean =>
      ids.every((id) => {
        const arr = id === null ? undefined : counts.get(id);
        return !arr || recipeCountViolations(arr, days).length === 0;
      });

    let current = evaluate();
    let best = current;
    let bestIds = generated.map((e) => e.recipeId);
    const t0 = 3;
    const t1 = 0.05;

    for (let it = 0; it < iterations; it++) {
      const temp = t0 * Math.pow(t1 / t0, it / iterations);
      const a = generated[Math.floor(rng() * generated.length)];
      const oldA = a.recipeId as string;

      if (generated.length < 2 || rng() < 0.6) {
        const pool = bySlot[a.slot];
        const next = pool[Math.floor(rng() * pool.length)];
        if (!next || next.id === oldA) continue;
        bump(counts, oldA, a.dayIndex, days, -1);
        bump(counts, next.id, a.dayIndex, days, 1);
        a.recipeId = next.id;
        let accepted = false;
        if (valid(next.id)) {
          const s = evaluate();
          const delta = s - current;
          if (delta <= 0 || rng() < Math.exp(-delta / temp)) {
            current = s;
            accepted = true;
          }
        }
        if (!accepted) {
          bump(counts, next.id, a.dayIndex, days, -1);
          bump(counts, oldA, a.dayIndex, days, 1);
          a.recipeId = oldA;
        }
      } else {
        const b = generated[Math.floor(rng() * generated.length)];
        const oldB = b.recipeId as string;
        if (a === b || oldA === oldB) continue;
        const recA = ctx.recipes.get(oldA);
        const recB = ctx.recipes.get(oldB);
        if (!recA?.slots.includes(b.slot) || !recB?.slots.includes(a.slot)) continue;
        bump(counts, oldA, a.dayIndex, days, -1);
        bump(counts, oldB, b.dayIndex, days, -1);
        bump(counts, oldB, a.dayIndex, days, 1);
        bump(counts, oldA, b.dayIndex, days, 1);
        a.recipeId = oldB;
        b.recipeId = oldA;
        let accepted = false;
        if (valid(oldA, oldB)) {
          const s = evaluate();
          const delta = s - current;
          if (delta <= 0 || rng() < Math.exp(-delta / temp)) {
            current = s;
            accepted = true;
          }
        }
        if (!accepted) {
          bump(counts, oldB, a.dayIndex, days, -1);
          bump(counts, oldA, b.dayIndex, days, -1);
          bump(counts, oldA, a.dayIndex, days, 1);
          bump(counts, oldB, b.dayIndex, days, 1);
          a.recipeId = oldA;
          b.recipeId = oldB;
        }
      }
      if (current < best - 1e-9) {
        best = current;
        bestIds = generated.map((e) => e.recipeId);
      }
    }
    generated.forEach((e, i) => {
      e.recipeId = bestIds[i];
    });
  }

  return { ok: true, ...finalize(ctx, fixed, generated, pinned) };
}
