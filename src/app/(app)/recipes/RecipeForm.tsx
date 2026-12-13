"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { lv } from "@/messages/lv";
import { Autocomplete } from "@/components/Autocomplete";
import { btnCls, btnPrimaryCls, errorCls, inputCls } from "@/components/ui";
import {
  BASE_UNITS,
  CATEGORY_VALUES,
  DISH_TYPES,
  SLOT_VALUES,
  recipeInput,
  type IngredientOption,
  type RecipeInput,
} from "@/lib/schemas";
import { saveIngredient } from "../ingredients/actions";
import { saveRecipe } from "./actions";

const emptyRow: RecipeInput["ingredients"][number] = {
  ingredient_id: "",
  quantity: 1,
  quantity_max: null,
  unit: "",
  is_optional: false,
  alt_group: null,
  estimated: false,
};

const optionalNumber = (v: unknown): number | null =>
  v === "" || v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v);

function QuickIngredient({
  onCreated,
  onCancel,
}: {
  onCreated: (o: IngredientOption) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState<(typeof CATEGORY_VALUES)[number]>("vegetables");
  const [baseUnit, setBaseUnit] = useState<(typeof BASE_UNITS)[number]>("g");
  const [packageSize, setPackageSize] = useState("");
  const [shelfLife, setShelfLife] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    setError(null);
    const res = await saveIngredient({
      id: null,
      name,
      category,
      base_unit: baseUnit,
      package_size: optionalNumber(packageSize),
      package_label: null,
      shelf_life_days_opened: optionalNumber(shelfLife),
      is_pantry_staple: false,
      units: [],
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error === "duplicate" ? lv.errors.duplicate : lv.errors.invalid);
      return;
    }
    onCreated(res.data);
  }

  return (
    <div className="col-span-full grid grid-cols-2 gap-2 rounded border border-dashed p-3 sm:grid-cols-6">
      <input
        className={`${inputCls} col-span-2`}
        placeholder={lv.ingredients.fields.name}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <select
        className={`${inputCls} col-span-2`}
        value={category}
        onChange={(e) => setCategory(e.target.value as typeof category)}
      >
        {CATEGORY_VALUES.map((c) => (
          <option key={c} value={c}>
            {lv.categories[c]}
          </option>
        ))}
      </select>
      <select
        className={inputCls}
        value={baseUnit}
        onChange={(e) => setBaseUnit(e.target.value as typeof baseUnit)}
      >
        {BASE_UNITS.map((u) => (
          <option key={u} value={u}>
            {lv.baseUnits[u]}
          </option>
        ))}
      </select>
      <input
        className={inputCls}
        inputMode="decimal"
        placeholder={lv.ingredients.fields.packageSize}
        value={packageSize}
        onChange={(e) => setPackageSize(e.target.value)}
      />
      <input
        className={inputCls}
        inputMode="numeric"
        placeholder={lv.ingredients.fields.shelfLife}
        value={shelfLife}
        onChange={(e) => setShelfLife(e.target.value)}
      />
      <div className="col-span-full flex items-center gap-2">
        <button type="button" className={btnPrimaryCls} disabled={busy || !name.trim()} onClick={create}>
          {lv.common.add}
        </button>
        <button type="button" className={btnCls} onClick={onCancel}>
          {lv.common.cancel}
        </button>
        {error && <span className={errorCls}>{error}</span>}
      </div>
    </div>
  );
}

export function RecipeForm({
  initial,
  ingredients,
}: {
  initial: RecipeInput;
  ingredients: IngredientOption[];
}) {
  const router = useRouter();
  const [options, setOptions] = useState(ingredients);
  const [creatingFor, setCreatingFor] = useState<number | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RecipeInput>({ resolver: zodResolver(recipeInput), defaultValues: initial });
  const { fields, append, remove } = useFieldArray({ control, name: "ingredients" });
  const rows = useWatch({ control, name: "ingredients" });
  const byId = new Map(options.map((o) => [o.id, o]));

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    const res = await saveRecipe(values);
    if (!res.ok) {
      setServerError(res.error === "notFound" ? lv.errors.notFound : lv.errors.generic);
      return;
    }
    router.push("/recipes");
    router.refresh();
  });

  const rowErrors = (errors.ingredients ?? []) as Record<string, { message?: string }>[];

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">{lv.recipes.fields.title}</span>
        <input className={inputCls} {...register("title")} />
        {errors.title && <span className={errorCls}>{errors.title.message}</span>}
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium">{lv.recipes.fields.slots}</legend>
        <div className="flex flex-wrap gap-4">
          {SLOT_VALUES.map((s) => (
            <label key={s} className="flex items-center gap-2">
              <input type="checkbox" value={s} {...register("slots")} />
              {lv.slots[s]}
            </label>
          ))}
        </div>
        {errors.slots && <span className={errorCls}>{errors.slots.message}</span>}
      </fieldset>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">{lv.recipes.fields.dishType}</span>
        <select className={inputCls} {...register("dish_type")}>
          {DISH_TYPES.map((d) => (
            <option key={d} value={d}>
              {lv.dishTypes[d]}
            </option>
          ))}
        </select>
      </label>

      <div className="flex flex-wrap gap-4">
        <label className="flex items-center gap-2">
          <input type="checkbox" {...register("prep_ahead")} />
          {lv.recipes.fields.prepAhead}
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" {...register("batch_cookable")} />
          {lv.recipes.fields.batchCookable}
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" {...register("is_active")} />
          {lv.recipes.fields.active}
        </label>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{lv.recipes.fields.ingredients}</h2>
        {fields.map((field, i) => {
          const selected = byId.get(rows?.[i]?.ingredient_id ?? "");
          const unitChoices = selected ? [selected.base_unit, ...selected.units] : [];
          const err = rowErrors[i];
          return (
            <div key={field.id} className="grid grid-cols-2 gap-2 rounded border p-3 sm:grid-cols-6">
              <Autocomplete
                className="col-span-2"
                options={options}
                value={rows?.[i]?.ingredient_id ?? ""}
                placeholder={lv.recipes.ingredientRow.choose}
                actionLabel={lv.recipes.ingredientRow.newIngredient}
                onAction={() => setCreatingFor(i)}
                onChange={(value) => {
                  setValue(`ingredients.${i}.ingredient_id`, value, { shouldValidate: !!value });
                  const opt = byId.get(value);
                  if (opt) setValue(`ingredients.${i}.unit`, opt.base_unit);
                }}
              />
              <input
                className={inputCls}
                inputMode="decimal"
                step="any"
                type="number"
                placeholder={lv.recipes.ingredientRow.quantity}
                {...register(`ingredients.${i}.quantity`, { valueAsNumber: true })}
              />
              <input
                className={inputCls}
                inputMode="decimal"
                step="any"
                type="number"
                placeholder={lv.recipes.ingredientRow.max}
                {...register(`ingredients.${i}.quantity_max`, { setValueAs: optionalNumber })}
              />
              <select className={inputCls} {...register(`ingredients.${i}.unit`)}>
                <option value="">{lv.recipes.ingredientRow.unit}</option>
                {unitChoices.map((u) => (
                  <option key={u} value={u}>
                    {u === "g" || u === "ml" || u === "pcs" ? lv.baseUnits[u] : u}
                  </option>
                ))}
              </select>
              <input
                className={inputCls}
                placeholder={lv.recipes.ingredientRow.altGroup}
                {...register(`ingredients.${i}.alt_group`, {
                  setValueAs: (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null),
                })}
              />
              <div className="col-span-full flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" {...register(`ingredients.${i}.is_optional`)} />
                  {lv.recipes.ingredientRow.optional}
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" {...register(`ingredients.${i}.estimated`)} />
                  {lv.recipes.ingredientRow.estimated}
                </label>
                <button type="button" className={`${btnCls} ml-auto`} onClick={() => remove(i)}>
                  {lv.common.remove}
                </button>
              </div>
              {err && (
                <div className="col-span-full flex flex-col">
                  {Object.entries(err).map(([k, e]) =>
                    e?.message ? (
                      <span key={k} className={errorCls}>
                        {e.message}
                      </span>
                    ) : null,
                  )}
                </div>
              )}
              {creatingFor === i && (
                <QuickIngredient
                  onCancel={() => setCreatingFor(null)}
                  onCreated={(o) => {
                    setOptions((prev) => [...prev, o].sort((a, b) => a.name.localeCompare(b.name, "lv")));
                    setValue(`ingredients.${i}.ingredient_id`, o.id);
                    setValue(`ingredients.${i}.unit`, o.base_unit);
                    setCreatingFor(null);
                  }}
                />
              )}
            </div>
          );
        })}
        <div>
          <button type="button" className={btnCls} onClick={() => append({ ...emptyRow })}>
            {lv.recipes.ingredientRow.addRow}
          </button>
        </div>
        {(errors.ingredients?.message || errors.ingredients?.root?.message) && (
          <span className={errorCls}>
            {errors.ingredients?.message ?? errors.ingredients?.root?.message}
          </span>
        )}
      </section>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">{lv.recipes.fields.instructions}</span>
        <textarea
          rows={5}
          className={inputCls}
          {...register("instructions", { setValueAs: (v: unknown) => (typeof v === "string" && v ? v : null) })}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">{lv.recipes.fields.notes}</span>
        <textarea
          rows={2}
          className={inputCls}
          {...register("notes", { setValueAs: (v: unknown) => (typeof v === "string" && v ? v : null) })}
        />
      </label>

      <div className="flex items-center gap-3">
        <button type="submit" className={btnPrimaryCls} disabled={isSubmitting}>
          {isSubmitting ? lv.common.saving : lv.common.save}
        </button>
        <button type="button" className={btnCls} onClick={() => router.push("/recipes")}>
          {lv.common.cancel}
        </button>
        {serverError && <span className={errorCls}>{serverError}</span>}
      </div>
    </form>
  );
}
