import type { PlanEntry } from "@/lib/planner";
import type { SavePlanInput } from "@/lib/plans/schemas";

export function entryToApi(e: PlanEntry): SavePlanInput["entries"][number] {
  return {
    day_index: e.dayIndex,
    slot: e.slot,
    recipe_id: e.recipeId,
    skipped: e.skipped,
    servings: e.servings,
    alt_choices: e.altChoices,
    locked: e.locked,
  };
}
