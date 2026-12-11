import type { PlannerError } from "@/lib/planner";
import { lv } from "@/messages/lv";

export function describePlannerError(error: PlannerError | "no_alternative"): string {
  if (error === "no_alternative") return lv.plans.errors.noAlternative;
  if (error.kind === "unsatisfiable") {
    const slots = error.slots.map((s) => lv.slots[s]).join(" / ");
    return lv.plans.errors.unsatisfiable(slots, error.needed - error.available);
  }
  return lv.plans.errors.deadEnd(lv.slots[error.slot], error.dayIndex + 1);
}
