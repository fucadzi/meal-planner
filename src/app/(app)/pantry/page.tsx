import { requireUser } from "@/lib/auth";
import { loadPantry } from "@/lib/pantry/load";
import { effectiveExpiry, expiryStatus } from "@/lib/pantry/stock";
import { lv } from "@/messages/lv";
import { PantryManager, type PantryView, type PantryIngredientOption } from "./PantryManager";

export const instant = false;

export default async function PantryPage() {
  const { supabase, user } = await requireUser();
  const [rows, ingRes] = await Promise.all([
    loadPantry(supabase, user.id),
    supabase
      .from("ingredients")
      .select("id, name, base_unit, shelf_life_days_opened, is_pantry_staple")
      .eq("user_id", user.id)
      .order("name"),
  ]);
  if (ingRes.error) throw new Error(ingRes.error.message);

  const today = new Date().toISOString().slice(0, 10);
  const byId = new Map(ingRes.data.map((i) => [i.id, i]));

  const items: PantryView[] = rows
    .flatMap((r) => {
      const ing = byId.get(r.ingredientId);
      if (!ing) return [];
      const expiry = effectiveExpiry(r, {
        id: ing.id,
        name: ing.name,
        packageSize: null,
        shelfLifeDaysOpened: ing.shelf_life_days_opened,
        isPantryStaple: ing.is_pantry_staple,
      });
      return [
        {
          id: r.id,
          ingredientId: r.ingredientId,
          name: ing.name,
          unit: ing.base_unit,
          quantity: r.quantity,
          isOpened: r.isOpened,
          expiresOn: r.expiresOn,
          effectiveExpiry: expiry,
          status: expiryStatus(expiry, today),
        },
      ];
    })
    .sort((a, b) => {
      if (a.effectiveExpiry === b.effectiveExpiry) return a.name.localeCompare(b.name, "lv");
      if (a.effectiveExpiry === null) return 1;
      if (b.effectiveExpiry === null) return -1;
      return a.effectiveExpiry.localeCompare(b.effectiveExpiry);
    });

  const options: PantryIngredientOption[] = ingRes.data
    .filter((i) => !i.is_pantry_staple)
    .map((i) => ({ id: i.id, name: i.name, unit: i.base_unit }));

  return (
    <>
      <h1 className="text-2xl font-semibold">{lv.pantry.title}</h1>
      <p className="text-sm text-zinc-600">{lv.pantry.hint}</p>
      <PantryManager items={items} options={options} />
    </>
  );
}
