"use client";

import { useActionState, useState } from "react";
import { lv } from "@/messages/lv";
import { btnPrimaryCls, errorCls, inputCls } from "@/components/ui";
import { createPlan, type CreatePlanState } from "../actions";

export interface RecipeChoice {
  id: string;
  title: string;
  dish_type: "breakfast" | "soup" | "snack" | "main";
}

type Group = RecipeChoice["dish_type"];
const GROUPS: { key: Group; label: string }[] = [
  { key: "breakfast", label: lv.dishGroups.breakfast },
  { key: "soup", label: lv.dishGroups.soup },
  { key: "main", label: lv.dishGroups.main },
  { key: "snack", label: lv.dishGroups.snack },
];

function groupOf(r: RecipeChoice): Group {
  return r.dish_type;
}

function GroupedRecipes({ recipes, name }: { recipes: RecipeChoice[]; name: string }) {
  return (
    <div className="mt-2 flex flex-col gap-3">
      {GROUPS.map((g) => {
        const items = recipes.filter((r) => groupOf(r) === g.key);
        if (items.length === 0) return null;
        return (
          <fieldset key={g.key} className="rounded border bg-zinc-50 p-2">
            <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-zinc-600">
              {g.label} ({items.length})
            </legend>
            <ul className="grid gap-1 sm:grid-cols-2">
              {items.map((r) => (
                <li key={r.id}>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name={name} value={r.id} />
                    {r.title}
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        );
      })}
    </div>
  );
}

const norm = (s: string) => s.toLocaleLowerCase("lv").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

function IngredientPicker({ ingredients, name }: { ingredients: { id: string; name: string }[]; name: string }) {
  const [q, setQ] = useState("");
  const nq = norm(q.trim());
  return (
    <div className="mt-2">
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault();
        }}
        placeholder="🔍"
        aria-label="Search"
        className={inputCls}
      />
      <ul className="mt-2 grid max-h-60 gap-1 overflow-auto sm:grid-cols-2">
        {ingredients.map((i) => (
          <li key={i.id} hidden={!!nq && !norm(i.name).includes(nq)}>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name={name} value={i.id} />
              {i.name}
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

const initial: CreatePlanState = {};

export function NewPlanForm({
  defaultName,
  recipes,
  ingredients,
}: {
  defaultName: string;
  recipes: RecipeChoice[];
  ingredients: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(createPlan, initial);
  const [variety, setVariety] = useState(25);
  const f = lv.plans.form;

  return (
    <form action={action} className="flex max-w-xl flex-col gap-4">
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">{f.name}</span>
        <input type="text" name="name" defaultValue={defaultName} maxLength={100} required className={inputCls} />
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
        <GroupedRecipes recipes={recipes} name="excluded" />
      </details>
      <details className="rounded border p-3">
        <summary className="cursor-pointer text-sm font-medium">{f.require}</summary>
        <GroupedRecipes recipes={recipes} name="required" />
      </details>
      <details className="rounded border p-3">
        <summary className="cursor-pointer text-sm font-medium">{f.includeProducts}</summary>
        <IngredientPicker ingredients={ingredients} name="include_ingredient" />
      </details>
      <details className="rounded border p-3">
        <summary className="cursor-pointer text-sm font-medium">{f.excludeProducts}</summary>
        <IngredientPicker ingredients={ingredients} name="exclude_ingredient" />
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
