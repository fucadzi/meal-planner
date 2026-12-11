"use client";

import { useState } from "react";
import { rankAlternatives, type Alternative, type Slot } from "@/lib/planner";
import type { PlannerEnv, PlanSnapshot } from "@/lib/plans/edit";
import { lv } from "@/messages/lv";
import { btnCls, inputCls } from "@/components/ui";

function deltaLabel(a: Alternative): string {
  const parts: string[] = [];
  if (Math.abs(a.wasteDelta) >= 0.005) parts.push(lv.plans.editor.wasteDelta(a.wasteDelta));
  if (a.distinctDelta !== 0) parts.push(lv.plans.editor.distinctDelta(a.distinctDelta));
  return parts.length > 0 ? parts.join(" · ") : lv.plans.editor.noChange;
}

export function AlternativesSheet({
  snap,
  env,
  titles,
  target,
  onPick,
  onClose,
}: {
  snap: PlanSnapshot;
  env: PlannerEnv;
  titles: Record<string, string>;
  target: { dayIndex: number; slot: Slot };
  onPick: (alt: Alternative) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");

  const ranked = rankAlternatives({
    days: snap.days,
    persons: snap.persons,
    recipes: env.recipes,
    ingredients: env.ingredients,
    pantry: env.pantry,
    weights: env.weights,
    entries: snap.entries,
    dayIndex: target.dayIndex,
    slot: target.slot,
  });
  const needle = query.trim().toLocaleLowerCase("lv");
  const shown = needle
    ? ranked.filter((a) => (titles[a.recipeId] ?? "").toLocaleLowerCase("lv").includes(needle))
    : ranked;

  return (
    <div className="fixed inset-0 z-20 flex justify-end bg-black/30" onClick={onClose}>
      <aside
        className="flex h-full w-full max-w-md flex-col gap-3 overflow-y-auto bg-white p-4 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">
            {lv.plans.editor.sheetTitle} · {lv.slots[target.slot]}
          </h2>
          <button type="button" className={btnCls} onClick={onClose}>
            {lv.plans.editor.close}
          </button>
        </div>
        <input
          className={inputCls}
          placeholder={lv.plans.editor.searchRecipes}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <ul className="flex flex-col gap-2">
          {shown.map((a) => (
            <li key={a.recipeId}>
              <button
                type="button"
                onClick={() => onPick(a)}
                className={`w-full rounded border p-2 text-left hover:bg-zinc-50 ${a.valid ? "" : "bg-zinc-100 text-zinc-500"}`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium">{titles[a.recipeId] ?? a.recipeId}</span>
                  {a.isCurrent && <span className="text-xs text-zinc-500">{lv.plans.editor.current}</span>}
                </div>
                <div className="text-xs text-zinc-600">{deltaLabel(a)}</div>
                {!a.valid && a.reason && (
                  <div className="text-xs text-red-600">{lv.plans.violations[a.reason]}</div>
                )}
              </button>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
