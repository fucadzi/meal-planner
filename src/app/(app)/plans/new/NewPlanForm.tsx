"use client";

import { useActionState, useState } from "react";
import { lv } from "@/messages/lv";
import { btnPrimaryCls, errorCls, inputCls } from "@/components/ui";
import { createPlan, type CreatePlanState } from "../actions";

export interface RecipeChoice {
  id: string;
  title: string;
}

const initial: CreatePlanState = {};

export function NewPlanForm({
  defaultStartDate,
  recipes,
  ingredients,
}: {
  defaultStartDate: string;
  recipes: RecipeChoice[];
  ingredients: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(createPlan, initial);
  const [variety, setVariety] = useState(25);
  const f = lv.plans.form;

  return (
    <form action={action} className="flex max-w-xl flex-col gap-4">
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">{f.startDate}</span>
        <input type="date" name="start_date" defaultValue={defaultStartDate} required className={inputCls} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">{f.days}</span>
          <input type="number" name="days" min={1} max={31} defaultValue={7} required className={inputCls} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">{f.persons}</span>
          <input type="number" name="persons" min={1} max={20} defaultValue={1} required className={inputCls} />
        </label>
      </div>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">{f.variety}</span>
        <input
          type="range"
          name="variety"
          min={0}
          max={100}
          value={variety}
          onChange={(e) => setVariety(Number(e.target.value))}
        />
        <span className="flex justify-between text-xs text-zinc-600">
          <span>{f.minWaste}</span>
          <span>{f.moreVariety}</span>
        </span>
      </label>
      <details className="rounded border p-3">
        <summary className="cursor-pointer text-sm font-medium">{f.exclude}</summary>
        <ul className="mt-2 grid gap-1 sm:grid-cols-2">
          {recipes.map((r) => (
            <li key={r.id}>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="excluded" value={r.id} />
                {r.title}
              </label>
            </li>
          ))}
        </ul>
      </details>
      <details className="rounded border p-3">
        <summary className="cursor-pointer text-sm font-medium">{f.require}</summary>
        <ul className="mt-2 grid gap-1 sm:grid-cols-2">
          {recipes.map((r) => (
            <li key={r.id}>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="required" value={r.id} />
                {r.title}
              </label>
            </li>
          ))}
        </ul>
      </details>
      <details className="rounded border p-3">
        <summary className="cursor-pointer text-sm font-medium">{f.includeProducts}</summary>
        <ul className="mt-2 grid gap-1 sm:grid-cols-2">
          {ingredients.map((i) => (
            <li key={i.id}>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="include_ingredient" value={i.id} />
                {i.name}
              </label>
            </li>
          ))}
        </ul>
      </details>
      <details className="rounded border p-3">
        <summary className="cursor-pointer text-sm font-medium">{f.excludeProducts}</summary>
        <ul className="mt-2 grid gap-1 sm:grid-cols-2">
          {ingredients.map((i) => (
            <li key={i.id}>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="exclude_ingredient" value={i.id} />
                {i.name}
              </label>
            </li>
          ))}
        </ul>
      </details>
      <div className="flex items-center gap-3">
        <button type="submit" className={btnPrimaryCls} disabled={pending}>
          {pending ? f.generating : f.generate}
        </button>
        {state.error && <span className={errorCls}>{state.error}</span>}
      </div>
    </form>
  );
}
