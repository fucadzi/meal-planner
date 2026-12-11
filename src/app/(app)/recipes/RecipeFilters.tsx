"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { btnCls, inputCls } from "@/components/ui";
import { lv } from "@/messages/lv";

const DEBOUNCE_MS = 300;
const MIN_CHARS = 2;

export function RecipeFilters({
  q,
  slot,
  inactive,
  slots,
}: {
  q: string;
  slot: string;
  inactive: boolean;
  slots: { value: string; label: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState(q);
  const [slotValue, setSlotValue] = useState(slot);
  const [showInactive, setShowInactive] = useState(inactive);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function apply(nextQ: string, nextSlot: string, nextInactive: boolean) {
    const params = new URLSearchParams();
    const trimmed = nextQ.trim();
    if (trimmed.length >= MIN_CHARS) params.set("q", trimmed);
    if (nextSlot) params.set("slot", nextSlot);
    if (nextInactive) params.set("inactive", "1");
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  function onQueryChange(value: string) {
    setQuery(value);
    if (timer.current) clearTimeout(timer.current);
    const len = value.trim().length;
    // Search from two symbols; empty input clears the search.
    if (len !== 0 && len < MIN_CHARS) return;
    timer.current = setTimeout(() => apply(value, slotValue, showInactive), DEBOUNCE_MS);
  }

  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (timer.current) clearTimeout(timer.current);
        apply(query, slotValue, showInactive);
      }}
    >
      <input
        name="q"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder={lv.recipes.searchPlaceholder}
        className={`${inputCls} flex-1 sm:max-w-sm`}
      />
      <select
        name="slot"
        value={slotValue}
        onChange={(e) => {
          setSlotValue(e.target.value);
          apply(query, e.target.value, showInactive);
        }}
        className={`${inputCls} sm:w-auto`}
      >
        <option value="">{lv.common.all}</option>
        {slots.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="inactive"
          value="1"
          checked={showInactive}
          onChange={(e) => {
            setShowInactive(e.target.checked);
            apply(query, slotValue, e.target.checked);
          }}
        />
        {lv.recipes.showInactive}
      </label>
      <button type="submit" className={btnCls}>
        {lv.common.search}
      </button>
    </form>
  );
}
