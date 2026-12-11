import { requireUser } from "@/lib/auth";
import { lv } from "@/messages/lv";
import { NewPlanForm } from "./NewPlanForm";

/** Next Monday (or today if it is Monday) as YYYY-MM-DD, computed in UTC. */
function nextMonday(): string {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const add = (8 - d.getUTCDay()) % 7;
  d.setUTCDate(d.getUTCDate() + add);
  return d.toISOString().slice(0, 10);
}

export const instant = false;

export default async function NewPlanPage() {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("recipes")
    .select("id, title")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .order("title");
  if (error) throw new Error(error.message);
  const { data: ingredients, error: ingError } = await supabase
    .from("ingredients")
    .select("id, name")
    .eq("user_id", user.id)
    .order("name");
  if (ingError) throw new Error(ingError.message);

  return (
    <>
      <h1 className="text-2xl font-semibold">{lv.plans.new}</h1>
      <NewPlanForm defaultStartDate={nextMonday()} recipes={data} ingredients={ingredients} />
    </>
  );
}
