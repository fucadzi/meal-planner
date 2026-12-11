"use client";

import Link from "next/link";
import { useMemo, useRef, useState, useTransition } from "react";
import {
  simulate,
  slotOrder,
  SLOTS,
  validatePlan,
  weightsFromVariety,
  DEFAULT_WEIGHTS,
  type Alternative,
  type PlanEntry,
  type Slot,
} from "@/lib/planner";
import {
  addDay,
  clearMeal,
  findEntry,
  reoptimize,
  removeDay,
  replaceRecipe,
  restoreMeal,
  setServings,
  skipMeal,
  toggleLock,
  type EditOutcome,
  type PlannerEnv,
  type PlanSnapshot,
} from "@/lib/plans/edit";
import { describePlannerError } from "@/lib/plans/errors";
import { aggregate, diff, formatDiff } from "@/lib/shopping";
import type { PantryRow } from "@/lib/pantry/stock";
import { toPantryStock } from "@/lib/pantry/stock";
import { entryToApi } from "./api";
import type { PlannerData } from "@/lib/plans/load";
import { lv } from "@/messages/lv";
import { btnCls, btnPrimaryCls, errorCls, inputCls } from "@/components/ui";
import { RecipePreviewButton } from "../../recipes/RecipePreview";
import { AlternativesSheet } from "./AlternativesSheet";
import { renamePlan, savePlan } from "./actions";

interface PlanInfo {
  id: string;
  name: string;
  startDate: string;
  days: number;
  persons: number;
  variety: number;
  excluded: string[];
}

const HISTORY_LIMIT = 20;
const seed = () => Math.floor(Math.random() * 2 ** 31);

export function PlanEditor({
  plan,
  initialEntries,
  data,
  pantry: pantryRows,
}: {
  plan: PlanInfo;
  initialEntries: PlanEntry[];
  data: PlannerData;
  pantry: PantryRow[];
}) {
  const [snap, setSnap] = useState<PlanSnapshot>({
    days: plan.days,
    persons: plan.persons,
    startDate: plan.startDate,
    entries: initialEntries,
  });
  const [history, setHistory] = useState<PlanSnapshot[]>([]);
  const [sheet, setSheet] = useState<{ dayIndex: number; slot: Slot } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [, startTransition] = useTransition();
  const savedRef = useRef<PlanSnapshot>(snap);
  const queueRef = useRef<Promise<void>>(Promise.resolve());

  const ingredients = useMemo(() => new Map(data.ingredients.map((i) => [i.id, i])), [data.ingredients]);
  const allRecipes = useMemo(() => new Map(data.recipes.map((r) => [r.id, r])), [data.recipes]);
  const weights = useMemo(() => weightsFromVariety(plan.variety), [plan.variety]);
  const pantry = useMemo(
    () => toPantryStock(pantryRows, ingredients, snap.startDate),
    [pantryRows, ingredients, snap.startDate],
  );
  const env: PlannerEnv = useMemo(
    () => ({
      recipes: data.recipes.filter((r) => !plan.excluded.includes(r.id)),
      ingredients,
      pantry,
      weights,
    }),
    [data.recipes, plan.excluded, ingredients, pantry, weights],
  );

  const score = useMemo(
    () =>
      simulate(
        {
          days: snap.days,
          persons: snap.persons,
          recipes: allRecipes,
          ingredients,
          pantry,
          weights: { ...DEFAULT_WEIGHTS, ...weights },
        },
        snap.entries,
      ),
    [snap, allRecipes, ingredients, pantry, weights],
  );

  const violations = useMemo(
    () => validatePlan({ days: snap.days, entries: snap.entries, recipes: allRecipes }),
    [snap, allRecipes],
  );
  const violationAt = (d: number, s: Slot) => violations.find((v) => v.dayIndex === d && v.slot === s);

  function persist(next: PlanSnapshot) {
    setStatus("saving");
    const nextScore = simulate(
      {
        days: next.days,
        persons: next.persons,
        recipes: allRecipes,
        ingredients,
        pantry,
        weights: { ...DEFAULT_WEIGHTS, ...weights },
      },
      next.entries,
    );
    queueRef.current = queueRef.current.then(async () => {
      const res = await savePlan({
        planId: plan.id,
        days: next.days,
        persons: next.persons,
        start_date: next.startDate,
        entries: next.entries.map(entryToApi),
        score: {
          totalWaste: nextScore.totalWaste,
          distinctIngredients: nextScore.distinctIngredients,
          total: nextScore.total,
        },
      });
      if (res.ok) {
        savedRef.current = next;
        setStatus("saved");
      } else {
        setSnap(savedRef.current);
        setError(lv.plans.errors.saveFailed);
        setStatus("idle");
      }
    });
  }

  function shoppingItems(s: PlanSnapshot) {
    return aggregate({
      days: s.days,
      persons: s.persons,
      entries: s.entries,
      recipes: allRecipes,
      ingredients,
      meta: new Map(Object.entries(data.meta)),
      pantry,
      weights,
    });
  }

  function announceDiff(before: PlanSnapshot, after: PlanSnapshot) {
    const changes = diff(shoppingItems(before), shoppingItems(after));
    if (changes.length === 0) {
      setToast(null);
      return;
    }
    setToast(lv.shopping.diffToast(formatDiff(changes)));
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 6000);
  }

  function commit(next: PlanSnapshot) {
    setError(null);
    announceDiff(snap, next);
    setHistory((h) => [...h.slice(-(HISTORY_LIMIT - 1)), snap]);
    setSnap(next);
    startTransition(() => persist(next));
  }

  function commitEntries(entries: PlanEntry[]) {
    commit({ ...snap, entries });
  }

  function commitOutcome<T extends PlanSnapshot | PlanEntry[]>(
    out: EditOutcome<T>,
    toSnap: (v: T) => PlanSnapshot,
  ) {
    if (out.ok) commit(toSnap(out.value));
    else setError(describePlannerError(out.error));
  }

  function undo() {
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    setSnap(prev);
    startTransition(() => persist(prev));
  }

  function pick(alt: Alternative) {
    if (!sheet) return;
    if (!alt.valid) return;
    commitEntries(replaceRecipe(snap.entries, sheet.dayIndex, sheet.slot, alt.recipeId, alt.altChoices));
    setSheet(null);
  }

  function changeServings(e: PlanEntry, delta: number) {
    commitEntries(setServings(snap.entries, e.dayIndex, e.slot, e.servings + delta));
  }

  function renderCell(d: number, slot: Slot) {
    const e = findEntry(snap.entries, d, slot);
    const violation = violationAt(d, slot);
    const btn = "rounded border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-100";
    return (
      <div
        key={slot}
        className={`flex flex-col gap-1 rounded border p-2 text-sm ${violation ? "border-red-400" : "border-zinc-200"}`}
      >
        <div className="text-xs font-medium text-zinc-500">{lv.slots[slot]}</div>
        {!e ? (
          <>
            <div className="text-zinc-400">{lv.plans.editor.empty}</div>
            <div className="flex gap-1">
              <button
                type="button"
                className={btn}
                onClick={() => commitOutcome(restoreMeal(snap, env, d, slot), (v) => ({ ...snap, entries: v }))}
              >
                {lv.plans.editor.fill}
              </button>
              <button type="button" className={btn} onClick={() => setSheet({ dayIndex: d, slot })}>
                {lv.plans.editor.change}
              </button>
            </div>
          </>
        ) : e.skipped ? (
          <>
            <div className="text-zinc-500">{lv.plans.editor.skipped}</div>
            <div className="flex gap-1">
              <button
                type="button"
                className={btn}
                onClick={() => commitOutcome(restoreMeal(snap, env, d, slot), (v) => ({ ...snap, entries: v }))}
              >
                {lv.plans.editor.restore}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="font-medium">
              {e.recipeId ? (data.titles[e.recipeId] ?? e.recipeId) : lv.common.none}
            </div>
            {Object.values(e.altChoices).length > 0 && (
              <div className="flex flex-wrap gap-1">
                {Object.values(e.altChoices).map((id) => (
                  <span key={id} className="rounded bg-zinc-100 px-1.5 py-0.5 text-xs">
                    {data.ingredientNames[id] ?? id}
                  </span>
                ))}
              </div>
            )}
            {violation && <div className="text-xs text-red-600">{lv.plans.violations[violation.kind]}</div>}
            <div className="flex flex-wrap items-center gap-1">
              <button type="button" className={btn} onClick={() => changeServings(e, -0.5)} aria-label="−">
                −
              </button>
              <span className="min-w-12 text-center text-xs">
                {e.servings} {lv.plans.editor.servings.toLowerCase()}
              </span>
              <button type="button" className={btn} onClick={() => changeServings(e, 0.5)} aria-label="+">
                +
              </button>
              <button
                type="button"
                className={btn}
                onClick={() => commitEntries(toggleLock(snap.entries, d, slot))}
              >
                {e.locked ? `🔒 ${lv.plans.editor.unlock}` : lv.plans.editor.lock}
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {e.recipeId && <RecipePreviewButton recipeId={e.recipeId} className={btn} />}
              <button type="button" className={btn} onClick={() => setSheet({ dayIndex: d, slot })}>
                {lv.plans.editor.change}
              </button>
              <button type="button" className={btn} onClick={() => commitEntries(skipMeal(snap.entries, d, slot))}>
                {lv.plans.editor.skip}
              </button>
              <button type="button" className={btn} onClick={() => commitEntries(clearMeal(snap.entries, d, slot))}>
                {lv.plans.editor.clear}
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  const slots = [...SLOTS].sort((a, b) => slotOrder(a) - slotOrder(b));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <input
          type="text"
          aria-label={lv.plans.form.name}
          className={`${inputCls} !w-auto min-w-0 flex-1 !text-2xl font-semibold`}
          maxLength={100}
          defaultValue={plan.name}
          onBlur={(e) => {
            const input = e.target;
            const v = input.value.trim();
            if (v === "") {
              input.value = input.defaultValue;
            } else if (v !== input.defaultValue) {
              input.defaultValue = v;
              input.value = v;
              void renamePlan(plan.id, v);
            }
          }}
        />
        <Link href={`/plans/${plan.id}/shopping`} className={btnPrimaryCls}>
          {lv.shopping.link}
        </Link>
        <Link href="/plans" className={btnCls}>
          {lv.plans.title}
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded border border-zinc-200 p-3 text-sm">
        <span>
          {lv.plans.editor.waste}: <b>{lv.plans.editor.wasteValue(score.totalWaste)}</b>
        </span>
        <span>
          {lv.plans.editor.products}: <b>{score.distinctIngredients}</b>
        </span>
        <label className="flex items-center gap-2">
          {lv.plans.editor.persons}
          <input
            type="number"
            min={1}
            max={20}
            className={`${inputCls} !w-20`}
            value={snap.persons}
            onChange={(e) => {
              const n = Math.min(20, Math.max(1, Number(e.target.value) || 1));
              commit({ ...snap, persons: n });
            }}
          />
        </label>
        <span className="ml-auto text-zinc-500">
          {status === "saving" ? lv.plans.editor.saving : status === "saved" ? lv.plans.editor.saved : ""}
        </span>
        <button type="button" className={btnCls} disabled={history.length === 0} onClick={undo}>
          {lv.plans.editor.undo}
        </button>
        <button
          type="button"
          className={btnPrimaryCls}
          onClick={() => commitOutcome(reoptimize(snap, env, seed()), (v) => v)}
        >
          {lv.plans.editor.reoptimize}
        </button>
      </div>

      {error && <p className={errorCls}>{error}</p>}

      {toast && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-10 max-w-[90vw] -translate-x-1/2 rounded bg-zinc-900 px-4 py-2 text-sm text-white shadow-lg"
        >
          {toast}
        </div>
      )}

      <div className="flex flex-col gap-4">
        {Array.from({ length: snap.days }, (_, d) => (
          <section key={d} className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">{lv.plans.editor.day(d + 1)}</h2>
              {snap.days > 1 && (
                <button
                  type="button"
                  className={btnCls}
                  onClick={() => {
                    if (window.confirm(lv.plans.editor.confirmRemoveDay)) commit(removeDay(snap, d));
                  }}
                >
                  {lv.plans.editor.removeDay}
                </button>
              )}
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{slots.map((s) => renderCell(d, s))}</div>
          </section>
        ))}
      </div>

      <div>
        <button
          type="button"
          className={btnCls}
          disabled={snap.days >= 31}
          onClick={() => commitOutcome(addDay(snap, env, seed()), (v) => v)}
        >
          {lv.plans.editor.addDay}
        </button>
      </div>

      {sheet && (
        <AlternativesSheet
          snap={snap}
          env={env}
          titles={data.titles}
          target={sheet}
          onPick={pick}
          onClose={() => setSheet(null)}
        />
      )}
    </div>
  );
}
