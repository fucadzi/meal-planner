"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { lv } from "@/messages/lv";
import { btnCls, btnPrimaryCls, errorCls, inputCls } from "@/components/ui";
import { BASE_UNITS, CATEGORY_VALUES, ingredientInput, type IngredientInput } from "@/lib/schemas";
import { saveIngredient } from "./actions";

const optionalNumber = (v: unknown): number | null =>
  v === "" || v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v);

export const blankIngredient: IngredientInput = {
  id: null,
  name: "",
  category: "vegetables",
  base_unit: "g",
  package_size: null,
  package_label: null,
  shelf_life_days_opened: null,
  is_pantry_staple: false,
  units: [],
};

export function IngredientForm({ initial }: { initial: IngredientInput }) {
  const router = useRouter();
  const [status, setStatus] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<IngredientInput>({ resolver: zodResolver(ingredientInput), defaultValues: initial });
  const { fields, append, remove } = useFieldArray({ control, name: "units" });
  const isNew = initial.id === null;

  const onSubmit = handleSubmit(async (values) => {
    setStatus(null);
    const res = await saveIngredient(values);
    if (!res.ok) {
      setIsError(true);
      setStatus(res.error === "duplicate" ? lv.errors.duplicate : lv.errors.generic);
      return;
    }
    setIsError(false);
    setStatus(lv.common.saved);
    if (isNew) reset(blankIngredient);
    router.refresh();
  });

  return (
    <form onSubmit={onSubmit} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <label className="col-span-2 flex flex-col gap-1">
        <span className="text-sm">{lv.ingredients.fields.name}</span>
        <input className={inputCls} {...register("name")} />
        {errors.name && <span className={errorCls}>{errors.name.message}</span>}
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm">{lv.ingredients.fields.category}</span>
        <select className={inputCls} {...register("category")}>
          {CATEGORY_VALUES.map((c) => (
            <option key={c} value={c}>
              {lv.categories[c]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm">{lv.ingredients.fields.baseUnit}</span>
        <select className={inputCls} {...register("base_unit")}>
          {BASE_UNITS.map((u) => (
            <option key={u} value={u}>
              {lv.baseUnits[u]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm">{lv.ingredients.fields.packageSize}</span>
        <input
          className={inputCls}
          type="number"
          step="any"
          inputMode="decimal"
          {...register("package_size", { setValueAs: optionalNumber })}
        />
        {errors.package_size && <span className={errorCls}>{errors.package_size.message}</span>}
      </label>
      <label className="col-span-1 flex flex-col gap-1 sm:col-span-2">
        <span className="text-sm">{lv.ingredients.fields.packageLabel}</span>
        <input
          className={inputCls}
          {...register("package_label", {
            setValueAs: (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null),
          })}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm">{lv.ingredients.fields.shelfLife}</span>
        <input
          className={inputCls}
          type="number"
          inputMode="numeric"
          {...register("shelf_life_days_opened", { setValueAs: optionalNumber })}
        />
        {errors.shelf_life_days_opened && (
          <span className={errorCls}>{errors.shelf_life_days_opened.message}</span>
        )}
      </label>
      <label className="col-span-full flex items-center gap-2 text-sm">
        <input type="checkbox" {...register("is_pantry_staple")} />
        {lv.ingredients.fields.staple}
      </label>

      <fieldset className="col-span-full flex flex-col gap-2">
        <legend className="text-sm font-medium">{lv.ingredients.fields.units}</legend>
        {fields.map((f, i) => (
          <div key={f.id} className="flex flex-wrap items-start gap-2">
            <div className="flex flex-col">
              <input
                className={inputCls}
                placeholder={lv.ingredients.fields.unitName}
                {...register(`units.${i}.unit`)}
              />
              {errors.units?.[i]?.unit && (
                <span className={errorCls}>{errors.units[i]?.unit?.message}</span>
              )}
            </div>
            <div className="flex flex-col">
              <input
                className={inputCls}
                type="number"
                step="any"
                inputMode="decimal"
                placeholder={lv.ingredients.fields.toBase}
                {...register(`units.${i}.to_base`, { valueAsNumber: true })}
              />
              {errors.units?.[i]?.to_base && (
                <span className={errorCls}>{errors.units[i]?.to_base?.message}</span>
              )}
            </div>
            <button type="button" className={btnCls} onClick={() => remove(i)}>
              {lv.common.remove}
            </button>
          </div>
        ))}
        <div>
          <button type="button" className={btnCls} onClick={() => append({ unit: "", to_base: 1 })}>
            {lv.ingredients.fields.addUnit}
          </button>
        </div>
      </fieldset>

      <div className="col-span-full flex items-center gap-3">
        <button type="submit" className={btnPrimaryCls} disabled={isSubmitting}>
          {isSubmitting ? lv.common.saving : lv.common.save}
        </button>
        {status && <span className={isError ? errorCls : "text-sm text-green-700"}>{status}</span>}
      </div>
    </form>
  );
}
