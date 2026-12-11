"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { PantryStock, PlanEntry } from "@/lib/planner";
import type { PlannerData } from "@/lib/plans/load";
import {
  aggregate,
  formatAmount,
  formatQty,
  reconcile,
  toText,
  CATEGORY_ORDER,
  type CheckState,
  type ExtraItem,
  type ShoppingRow,
} from "@/lib/shopping";
import { lv } from "@/messages/lv";
import { btnCls, btnPrimaryCls, errorCls, inputCls } from "@/components/ui";
import { addExtra, finishShopping, removeExtra, setCheck, setExtraChecked } from "./actions";

interface Props {
  plan: { id: string; days: number; persons: number; variety: number };
  entries: PlanEntry[];
  data: PlannerData;
  pantry: PantryStock[];
  initialChecks: CheckState[];
  initialExtras: ExtraItem[];
}

export function ShoppingList({ plan, entries, data, pantry, initialChecks, initialExtras }: Props) {
  const router = useRouter();
  const [finishing, setFinishing] = useState(false);
  const [checks, setChecks] = useState<CheckState[]>(initialChecks);
  const [extras, setExtras] = useState<ExtraItem[]>(initialExtras);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [label, setLabel] = useState("");
  const [qty, setQty] = useState("");
  const [adding, setAdding] = useState(false);

  const items = useMemo(
    () =>
      aggregate({
        days: plan.days,
        persons: plan.persons,
        entries,
        recipes: new Map(data.recipes.map((r) => [r.id, r])),
        ingredients: new Map(data.ingredients.map((i) => [i.id, i])),
        meta: new Map(Object.entries(data.meta)),
        pantry,
      }),
    [plan.days, plan.persons, entries, data, pantry],
  );
  const { rows, noLongerNeeded } = useMemo(() => reconcile(items, checks), [items, checks]);

  const atHomeIds = useMemo(
    () => new Set(checks.filter((c) => c.haveAtHome).map((c) => c.ingredientId)),
    [checks],
  );
  const staples = rows.filter((r) => r.item.isStaple);
  const atHome = rows.filter((r) => !r.item.isStaple && (r.haveAtHome || r.item.toBuy <= 0));
  const toBuy = rows.filter((r) => !r.item.isStaple && !r.haveAtHome && r.item.toBuy > 0);

  const byCategory = new Map<string, ShoppingRow[]>();
  for (const r of toBuy) byCategory.set(r.item.category, [...(byCategory.get(r.item.category) ?? []), r]);
  const categories = [...byCategory.keys()].sort(
    (a, b) =>
      (CATEGORY_ORDER as readonly string[]).indexOf(a) - (CATEGORY_ORDER as readonly string[]).indexOf(b),
  );

  function patchCheck(ingredientId: string, change: Partial<CheckState>) {
    const prev = checks;
    setChecks((cs) => {
      const existing = cs.find((c) => c.ingredientId === ingredientId);
      const next: CheckState = {
        ingredientId,
        checked: false,
        checkedPackages: null,
        haveAtHome: false,
        ...existing,
        ...change,
      };
      return [...cs.filter((c) => c.ingredientId !== ingredientId), next];
    });
    void setCheck({
      planId: plan.id,
      ingredientId,
      checked: change.checked,
      checkedPackages: change.checkedPackages,
      haveAtHome: change.haveAtHome,
    }).then((res) => {
      if (!res.ok) {
        setChecks(prev);
        setError(lv.plans.errors.saveFailed);
      }
    });
  }

  function toggleChecked(row: ShoppingRow) {
    const checked = !row.checked;
    patchCheck(row.item.ingredientId, {
      checked,
      checkedPackages: checked ? row.item.packages : null,
    });
  }

  async function submitExtra(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = label.trim();
    if (!trimmed) return;
    const q = qty.trim() === "" ? null : Number(qty.replace(",", "."));
    if (q !== null && !(q > 0)) return;
    setAdding(true);
    setError(null);
    const res = await addExtra({ planId: plan.id, label: trimmed, quantity: q, unit: null });
    setAdding(false);
    if (!res.ok) {
      setError(lv.errors.generic);
      return;
    }
    setExtras((xs) => [...xs, { id: res.data.id, label: trimmed, quantity: q, unit: null, checked: false }]);
    setLabel("");
    setQty("");
  }

  function toggleExtra(x: ExtraItem) {
    const prev = extras;
    setExtras((xs) => xs.map((y) => (y.id === x.id ? { ...y, checked: !x.checked } : y)));
    void setExtraChecked({ planId: plan.id, id: x.id }, !x.checked).then((res) => {
      if (!res.ok) {
        setExtras(prev);
        setError(lv.plans.errors.saveFailed);
      }
    });
  }

  function deleteExtra(x: ExtraItem) {
    const prev = extras;
    setExtras((xs) => xs.filter((y) => y.id !== x.id));
    void removeExtra({ planId: plan.id, id: x.id }).then((res) => {
      if (!res.ok) {
        setExtras(prev);
        setError(lv.plans.errors.saveFailed);
      }
    });
  }

  async function finish() {
    if (!window.confirm(lv.shopping.confirmFinish)) return;
    setFinishing(true);
    setError(null);
    const res = await finishShopping({ planId: plan.id });
    setFinishing(false);
    if (!res.ok) {
      setError(lv.errors.generic);
      return;
    }
    setChecks((cs) => cs.filter((c) => c.haveAtHome));
    router.refresh();
  }

  async function copy() {
    await navigator.clipboard.writeText(toText(items, extras, atHomeIds));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function renderRow(r: ShoppingRow) {
    const { item } = r;
    const detail: string[] = [];
    if (item.packages !== null && item.packageSize !== null) {
      detail.push(
        lv.shopping.usage(formatQty(item.toBuy, item.unit), formatQty(item.packages * item.packageSize, item.unit)),
      );
    }
    if (item.fromPantry > 0) detail.push(lv.shopping.fromPantry(formatQty(item.fromPantry, item.unit)));
    return (
      <li key={item.ingredientId} className="flex items-start gap-3 py-2">
        <input
          type="checkbox"
          className="mt-1 h-5 w-5"
          checked={r.checked}
          onChange={() => toggleChecked(r)}
          aria-label={item.name}
        />
        <div className="flex-1">
          <div className={r.checked ? "text-zinc-400 line-through" : ""}>
            <span className="font-medium">{item.name}</span> — {item.isStaple ? formatQty(item.needed, item.unit) : formatAmount(item)}
            {r.extraPackages > 0 && (
              <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800 no-underline">
                {lv.shopping.moreNeeded(r.extraPackages)}
              </span>
            )}
          </div>
          {detail.length > 0 && <div className="text-xs text-zinc-500">{detail.join(" · ")}</div>}
        </div>
        {!item.isStaple && (
          <button
            type="button"
            className="print:hidden rounded border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-100"
            onClick={() => patchCheck(item.ingredientId, { haveAtHome: !r.haveAtHome })}
          >
            {r.haveAtHome ? lv.shopping.remove : lv.shopping.haveAtHome}
          </button>
        )}
      </li>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <h1 className="text-2xl font-semibold">{lv.shopping.title}</h1>
        <div className="flex flex-wrap gap-2">
          <Link href={`/plans/${plan.id}`} className={btnCls}>
            {lv.shopping.back}
          </Link>
          <button type="button" className={btnCls} onClick={copy}>
            {copied ? lv.shopping.copied : lv.shopping.copy}
          </button>
          <button type="button" className={btnCls} onClick={() => window.print()}>
            {lv.shopping.print}
          </button>
          <button
            type="button"
            className={btnPrimaryCls}
            disabled={finishing || !checks.some((c) => c.checked && !c.haveAtHome)}
            onClick={finish}
          >
            {lv.shopping.finish}
          </button>
        </div>
      </div>
      <h1 className="hidden text-2xl font-semibold print:block">{lv.shopping.title}</h1>

      {error && <p className={errorCls}>{error}</p>}
      {rows.length === 0 && extras.length === 0 && <p className="text-zinc-500">{lv.shopping.empty}</p>}

      {categories.map((cat) => (
        <section key={cat}>
          <h2 className="border-b border-zinc-200 pb-1 font-semibold">
            {(lv.categories as Record<string, string>)[cat] ?? cat}
          </h2>
          <ul className="divide-y divide-zinc-100">{byCategory.get(cat)?.map(renderRow)}</ul>
        </section>
      ))}

      <section>
        <h2 className="border-b border-zinc-200 pb-1 font-semibold">{lv.shopping.others}</h2>
        <ul className="divide-y divide-zinc-100">
          {extras.map((x) => (
            <li key={x.id} className="flex items-center gap-3 py-2">
              <input
                type="checkbox"
                className="h-5 w-5"
                checked={x.checked}
                onChange={() => toggleExtra(x)}
                aria-label={x.label}
              />
              <span className={`flex-1 ${x.checked ? "text-zinc-400 line-through" : ""}`}>
                {x.label}
                {x.quantity !== null && ` — ${x.quantity}${x.unit ? ` ${x.unit}` : ""}`}
              </span>
              <button
                type="button"
                className="print:hidden rounded border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-100"
                onClick={() => deleteExtra(x)}
              >
                {lv.shopping.remove}
              </button>
            </li>
          ))}
        </ul>
        <form onSubmit={submitExtra} className="mt-2 flex flex-wrap gap-2 print:hidden">
          <input
            className={`${inputCls} !w-auto flex-1`}
            placeholder={lv.shopping.itemLabel}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            maxLength={100}
          />
          <input
            className={`${inputCls} !w-24`}
            placeholder={lv.shopping.itemQty}
            inputMode="decimal"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
          />
          <button type="submit" className={btnPrimaryCls} disabled={adding || label.trim() === ""}>
            {lv.shopping.addItem}
          </button>
        </form>
      </section>

      {noLongerNeeded.length > 0 && (
        <section>
          <h2 className="border-b border-zinc-200 pb-1 font-semibold">{lv.shopping.noLongerNeeded}</h2>
          <ul className="divide-y divide-zinc-100">
            {noLongerNeeded.map((c) => (
              <li key={c.ingredientId} className="py-2 text-zinc-600">
                {data.ingredientNames[c.ingredientId] ?? c.ingredientId}
                {c.checkedPackages !== null && ` — ${c.checkedPackages} ${lv.shopping.packagesShort}`}
              </li>
            ))}
          </ul>
        </section>
      )}

      {atHome.length > 0 && (
        <section>
          <h2 className="border-b border-zinc-200 pb-1 font-semibold">{lv.shopping.atHomeSection}</h2>
          <ul className="divide-y divide-zinc-100">{atHome.map(renderRow)}</ul>
        </section>
      )}

      {staples.length > 0 && (
        <details>
          <summary className="cursor-pointer font-semibold">{lv.shopping.staples}</summary>
          <ul className="divide-y divide-zinc-100">{staples.map(renderRow)}</ul>
        </details>
      )}
    </div>
  );
}
