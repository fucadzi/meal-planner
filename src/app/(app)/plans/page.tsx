import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { lv } from "@/messages/lv";
import { btnCls, btnPrimaryCls } from "@/components/ui";
import { deletePlan, markPlanUsed } from "./actions";
import { parseSettings } from "@/lib/plans/schemas";

export const instant = false;

export default async function PlansPage() {
  const { supabase, user } = await requireUser();
  const { data: plans, error } = await supabase
    .from("meal_plans")
    .select("id, name, start_date, days, persons, score, status, settings")
    .eq("user_id", user.id)
    .in("status", ["draft", "active"])
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);

  return (
    <>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{lv.plans.title}</h1>
        <Link href="/plans/new" className={btnPrimaryCls}>
          {lv.plans.new}
        </Link>
      </div>
      {plans.length === 0 ? (
        <p className="text-zinc-500">{lv.plans.empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {plans.map((p) => {
            const usedAt = parseSettings(p.settings).usedAt;
            return (
            <li key={p.id} className="flex flex-wrap items-center gap-3 rounded border p-3">
              <Link href={`/plans/${p.id}`} className="min-w-0 flex-1 hover:underline">
                <span className="font-medium">{p.name ?? lv.plans.defaultName(p.start_date)}</span>
                <span className="ml-2 text-sm text-zinc-500">{lv.plans.summary(p.days, p.persons)}</span>
                {usedAt && <span className="ml-2 text-sm text-zinc-500">· {lv.plans.usedOn(usedAt)}</span>}
              </Link>
              <form action={markPlanUsed}>
                <input type="hidden" name="id" value={p.id} />
                <button type="submit" className={btnCls}>
                  {lv.plans.markUsed}
                </button>
              </form>
              <form action={deletePlan}>
                <input type="hidden" name="id" value={p.id} />
                <button type="submit" className={btnCls}>
                  {lv.plans.delete}
                </button>
              </form>
            </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
