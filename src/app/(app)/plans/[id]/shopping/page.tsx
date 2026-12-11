import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { loadPantry } from "@/lib/pantry/load";
import { toPantryStock } from "@/lib/pantry/stock";
import { loadPlannerData } from "@/lib/plans/load";
import { rowToEntry } from "@/lib/plans/mapping";
import { parseSettings } from "@/lib/plans/schemas";
import { ShoppingList } from "./ShoppingList";

export const instant = false;

export default async function ShoppingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await requireUser();

  const [planRes, checksRes, extrasRes, data] = await Promise.all([
    supabase
      .from("meal_plans")
      .select("*, meal_plan_entries(*)")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase.from("shopping_list_checks").select("*").eq("plan_id", id),
    supabase.from("shopping_list_extras").select("*").eq("plan_id", id).order("label"),
    loadPlannerData(supabase, user.id),
  ]);
  const plan = planRes.data;
  if (planRes.error || !plan) notFound();
  if (checksRes.error) throw new Error(checksRes.error.message);
  if (extrasRes.error) throw new Error(extrasRes.error.message);

  const settings = parseSettings(plan.settings);
  const pantry = toPantryStock(
    await loadPantry(supabase, user.id),
    new Map(data.ingredients.map((i) => [i.id, i])),
    plan.start_date,
  );

  return (
    <ShoppingList
      plan={{
        id: plan.id,
        days: plan.days,
        persons: plan.persons,
        variety: settings.variety,
      }}
      entries={plan.meal_plan_entries.map(rowToEntry)}
      data={data}
      pantry={pantry}
      initialChecks={checksRes.data.map((c) => ({
        ingredientId: c.ingredient_id,
        checked: c.checked,
        checkedPackages: c.checked_packages,
        haveAtHome: c.have_at_home,
      }))}
      initialExtras={extrasRes.data.map((e) => ({
        id: e.id,
        label: e.label,
        quantity: e.quantity,
        unit: e.unit,
        checked: e.checked,
      }))}
    />
  );
}
