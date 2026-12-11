import { requireUser } from "@/lib/auth";
import { lv } from "@/messages/lv";
import type { IngredientInput } from "@/lib/schemas";
import { IngredientForm, blankIngredient } from "./IngredientForm";

export const instant = false;

export default async function IngredientsPage() {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("ingredients")
    .select("*, ingredient_units(unit, to_base)")
    .eq("user_id", user.id)
    .order("name");
  if (error) throw new Error(error.message);

  return (
    <>
      <h1 className="text-2xl font-semibold">{lv.ingredients.title}</h1>
      <p className="text-sm text-zinc-600">{lv.ingredients.hint}</p>

      <details className="rounded border p-3">
        <summary className="cursor-pointer font-medium">{lv.ingredients.new}</summary>
        <div className="mt-3">
          <IngredientForm initial={blankIngredient} />
        </div>
      </details>

      {data.length === 0 ? (
        <p className="text-zinc-500">{lv.ingredients.empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {data.map((i) => {
            const initial: IngredientInput = {
              id: i.id,
              name: i.name,
              category: i.category,
              base_unit: i.base_unit as IngredientInput["base_unit"],
              package_size: i.package_size,
              package_label: i.package_label,
              shelf_life_days_opened: i.shelf_life_days_opened,
              is_pantry_staple: i.is_pantry_staple,
              units: i.ingredient_units.map((u) => ({ unit: u.unit, to_base: u.to_base })),
            };
            return (
              <li key={i.id}>
                <details className="rounded border p-3">
                  <summary className="flex cursor-pointer flex-wrap items-baseline gap-x-3">
                    <span className="font-medium">{i.name}</span>
                    <span className="text-xs text-zinc-500">
                      {lv.categories[i.category]}
                      {i.package_label ? ` · ${i.package_label}` : ""}
                    </span>
                  </summary>
                  <div className="mt-3">
                    <IngredientForm initial={initial} />
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
