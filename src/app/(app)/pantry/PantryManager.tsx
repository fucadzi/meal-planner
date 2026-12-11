"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ExpiryStatus } from "@/lib/pantry/stock";
import { lv } from "@/messages/lv";
import { btnCls, btnPrimaryCls, errorCls, inputCls } from "@/components/ui";
import { deletePantryItem, savePantryItem } from "./actions";

export interface PantryView {
  id: string;
  ingredientId: string;
  name: string;
  unit: string;
  quantity: number;
  isOpened: boolean;
  expiresOn: string | null;
  effectiveExpiry: string | null;
  status: ExpiryStatus;
}

export interface PantryIngredientOption {
  id: string;
  name: string;
  unit: string;
}

const statusCls: Record<ExpiryStatus, string> = {
  expired: "border-red-400 bg-red-50",
  soon: "border-amber-400 bg-amber-50",
  ok: "border-zinc-200",
  none: "border-zinc-200",
};

const unitLabel = (u: string) => (lv.baseUnits as Record<string, string>)[u] ?? u;

function Row({ item }: { item: PantryView }) {
  const router = useRouter();
  const [quantity, setQuantity] = useState(String(item.quantity));
  const [opened, setOpened] = useState(item.isOpened);
  const [expires, setExpires] = useState(item.expiresOn ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    const q = Number(quantity.replace(",", "."));
    if (!(q > 0)) {
      setError(lv.errors.invalid);
      return;
    }
    setBusy(true);
    setError(null);
    const res = await savePantryItem({
      id: item.id,
      ingredient_id: item.ingredientId,
      quantity: q,
      is_opened: opened,
      expires_on: expires === "" ? null : expires,
    });
    setBusy(false);
    if (!res.ok) setError(lv.errors.generic);
    else router.refresh();
  }

  async function remove() {
    setBusy(true);
    const res = await deletePantryItem(item.id);
    setBusy(false);
    if (!res.ok) setError(lv.errors.generic);
    else router.refresh();
  }

  return (
    <li className={`flex flex-col gap-2 rounded border p-3 ${statusCls[item.status]}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-medium">{item.name}</span>
        {item.status === "expired" && <span className="text-xs text-red-700">{lv.pantry.expired}</span>}
        {item.status === "soon" && <span className="text-xs text-amber-800">{lv.pantry.expiresSoon}</span>}
        {item.effectiveExpiry && !item.expiresOn && (
          <span className="text-xs text-zinc-500">{lv.pantry.autoExpiry(item.effectiveExpiry)}</span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          className={`${inputCls} !w-24`}
          inputMode="decimal"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          aria-label={lv.pantry.quantity}
        />
        <span className="text-sm text-zinc-600">{unitLabel(item.unit)}</span>
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" checked={opened} onChange={(e) => setOpened(e.target.checked)} />
          {lv.pantry.opened}
        </label>
        <input
          type="date"
          className={`${inputCls} !w-auto`}
          value={expires}
          onChange={(e) => setExpires(e.target.value)}
          aria-label={lv.pantry.expiresOn}
        />
        <button type="button" className={btnPrimaryCls} disabled={busy} onClick={save}>
          {lv.common.save}
        </button>
        <button type="button" className={btnCls} disabled={busy} onClick={remove}>
          {lv.pantry.remove}
        </button>
      </div>
      {error && <p className={errorCls}>{error}</p>}
    </li>
  );
}

export function PantryManager({ items, options }: { items: PantryView[]; options: PantryIngredientOption[] }) {
  const router = useRouter();
  const [ingredientId, setIngredientId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [opened, setOpened] = useState(false);
  const [expires, setExpires] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const selected = options.find((o) => o.id === ingredientId);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const q = Number(quantity.replace(",", "."));
    if (!ingredientId || !(q > 0)) {
      setError(lv.errors.invalid);
      return;
    }
    setBusy(true);
    setError(null);
    const res = await savePantryItem({
      ingredient_id: ingredientId,
      quantity: q,
      is_opened: opened,
      expires_on: expires === "" ? null : expires,
    });
    setBusy(false);
    if (!res.ok) {
      setError(lv.errors.generic);
      return;
    }
    setQuantity("");
    setOpened(false);
    setExpires("");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={add} className="flex flex-wrap items-center gap-2 rounded border p-3">
        <select className={`${inputCls} !w-auto min-w-48`} value={ingredientId} onChange={(e) => setIngredientId(e.target.value)}>
          <option value="">{lv.recipes.ingredientRow.choose}</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
        <input
          className={`${inputCls} !w-24`}
          inputMode="decimal"
          placeholder={lv.pantry.quantity}
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
        />
        <span className="text-sm text-zinc-600">{selected ? unitLabel(selected.unit) : ""}</span>
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" checked={opened} onChange={(e) => setOpened(e.target.checked)} />
          {lv.pantry.opened}
        </label>
        <input
          type="date"
          className={`${inputCls} !w-auto`}
          value={expires}
          onChange={(e) => setExpires(e.target.value)}
          aria-label={lv.pantry.expiresOn}
        />
        <button type="submit" className={btnPrimaryCls} disabled={busy}>
          {lv.pantry.add}
        </button>
        {error && <p className={errorCls}>{error}</p>}
      </form>

      {items.length === 0 ? (
        <p className="text-zinc-500">{lv.pantry.empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((i) => (
            <Row key={`${i.id}:${i.quantity}:${i.isOpened}:${i.expiresOn}`} item={i} />
          ))}
        </ul>
      )}
    </div>
  );
}
