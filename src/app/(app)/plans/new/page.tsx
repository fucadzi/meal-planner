import { requireUser } from "@/lib/auth";
import { lv } from "@/messages/lv";
import { NewPlanForm } from "./NewPlanForm";

export const instant = false;

export default async function NewPlanPage() {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("recipes")
    .select("id, title, dish_type")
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
      <NewPlanForm defaultName={lv.plans.defaultName(new Date().toISOString().slice(0, 10))} recipes={data} ingredients={ingredients} />
    </>
  );
}
