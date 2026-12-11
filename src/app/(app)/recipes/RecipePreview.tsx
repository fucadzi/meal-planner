"use client";

import { useState, useTransition } from "react";
import { lv } from "@/messages/lv";
import { btnCls } from "@/components/ui";
import { getRecipePreview, type RecipePreviewData } from "./preview";

export function RecipePreviewButton({ recipeId, className }: { recipeId: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<RecipePreviewData | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  function show() {
    setOpen(true);
    if (data) return;
    setFailed(false);
    startTransition(async () => {
      const res = await getRecipePreview(recipeId);
      if (res) setData(res);
      else setFailed(true);
    });
  }

  return (
    <>
      <button type="button" className={className ?? btnCls} onClick={show}>
        {lv.recipes.preview}
      </button>
      {open && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="flex max-h-[90vh] w-full max-w-lg flex-col gap-3 overflow-y-auto rounded bg-white p-4 text-left text-sm font-normal text-zinc-900 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-lg font-semibold">{data?.title ?? lv.common.loading}</h2>
              <button type="button" className={btnCls} onClick={() => setOpen(false)}>
                {lv.plans.editor.close}
              </button>
            </div>
            {pending && !data && <p className="text-zinc-500">{lv.common.loading}</p>}
            {failed && <p className="text-red-600">{lv.recipes.previewFailed}</p>}
            {data && (
              <>
                <div className="flex flex-wrap gap-1 text-xs text-zinc-600">
                  {data.slots.map((s) => (
                    <span key={s} className="rounded bg-zinc-100 px-2 py-0.5">
                      {lv.slots[s as keyof typeof lv.slots] ?? s}
                    </span>
                  ))}
                  {data.prepAhead && (
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-900">{lv.recipes.fields.prepAhead}</span>
                  )}
                  {data.batchCookable && (
                    <span className="rounded bg-zinc-100 px-2 py-0.5">{lv.recipes.fields.batchCookable}</span>
                  )}
                </div>
                <section>
                  <h3 className="font-semibold">{lv.recipes.fields.ingredients}</h3>
                  <ul className="mt-1 list-disc pl-5">
                    {data.ingredients.map((i, idx) => (
                      <li key={idx}>
                        {i.name} — {i.estimated ? "~" : ""}
                        {i.quantity}
                        {i.quantityMax != null ? `–${i.quantityMax}` : ""} {i.unit}
                        {i.altGroup && <span className="text-zinc-500"> ({lv.recipes.ingredientRow.altGroup}: {i.altGroup})</span>}
                        {i.optional && <span className="text-zinc-500"> ({lv.common.optional})</span>}
                      </li>
                    ))}
                  </ul>
                </section>
                {data.instructions && (
                  <section>
                    <h3 className="font-semibold">{lv.recipes.fields.instructions}</h3>
                    <p className="mt-1 whitespace-pre-wrap">{data.instructions}</p>
                  </section>
                )}
                {data.notes && (
                  <section>
                    <h3 className="font-semibold">{lv.recipes.fields.notes}</h3>
                    <p className="mt-1 whitespace-pre-wrap">{data.notes}</p>
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
