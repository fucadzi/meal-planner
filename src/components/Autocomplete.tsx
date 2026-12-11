"use client";

import { useEffect, useId, useRef, useState } from "react";
import { inputCls } from "@/components/ui";

export interface AutocompleteOption {
  id: string;
  name: string;
}

const norm = (s: string) => s.toLocaleLowerCase("lv").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export function Autocomplete({
  options,
  value,
  onChange,
  placeholder,
  className = "",
  actionLabel,
  onAction,
}: {
  options: AutocompleteOption[];
  value: string;
  onChange: (id: string) => void;
  placeholder?: string;
  className?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = options.find((o) => o.id === value);
  const [text, setText] = useState(selected?.name ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const [prevValue, setPrevValue] = useState(value);
  if (prevValue !== value) {
    setPrevValue(value);
    if (selected) setText(selected.name);
  }

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
        setText(selected?.name ?? "");
      }
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [selected?.name]);

  const q = norm(text.trim());
  const filtered = (q && text !== selected?.name ? options.filter((o) => norm(o.name).includes(q)) : options).slice(0, 50);

  function pick(id: string) {
    onChange(id);
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      if (filtered[active]) pick(filtered[active].id);
    } else if (e.key === "Escape") {
      setOpen(false);
      setText(selected?.name ?? "");
    }
  }

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <input
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        className={inputCls}
        placeholder={placeholder}
        value={text}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setText(e.target.value);
          setActive(0);
          setOpen(true);
          if (value) onChange("");
        }}
        onKeyDown={onKeyDown}
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-60 w-full min-w-48 overflow-auto rounded border border-zinc-300 bg-white shadow"
        >
          {filtered.map((o, i) => (
            <li
              key={o.id}
              role="option"
              aria-selected={o.id === value}
              className={`cursor-pointer px-3 py-2 ${i === active ? "bg-zinc-100" : ""}`}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(o.id);
              }}
            >
              {o.name}
            </li>
          ))}
          {onAction && actionLabel && (
            <li
              role="option"
              aria-selected={false}
              className="cursor-pointer border-t px-3 py-2 font-medium"
              onMouseDown={(e) => {
                e.preventDefault();
                setOpen(false);
                onAction();
              }}
            >
              {actionLabel}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
