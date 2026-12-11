import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { loadPantry } from "@/lib/pantry/load";
import { loadPlannerData } from "@/lib/plans/load";
import { rowToEntry } from "@/lib/plans/mapping";
import { parseSettings } from "@/lib/plans/schemas";
import { lv } from "@/messages/lv";
import { PlanEditor } from "./PlanEditor";

export const instant = false;

export default async function PlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await requireUser();

  const { data: plan, error } = await supabase
    .from("meal_plans")
    .select("*, meal_plan_entries(*)")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error || !plan) notFound();

  const data = await loadPlannerData(supabase, user.id);
  const pantry = await loadPantry(supabase, user.id);
  const settings = parseSettings(plan.settings);

  return (
    <PlanEditor
      plan={{
        id: plan.id,
        name: plan.name ?? lv.plans.defaultName(plan.start_date),
        startDate: plan.start_date,
        days: plan.days,
        persons: plan.persons,
        variety: settings.variety,
        excluded: settings.excluded,
      }}
      initialEntries={plan.meal_plan_entries.map(rowToEntry)}
      data={data}
      pantry={pantry}
    />
  );
}
