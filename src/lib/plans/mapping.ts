import { z } from "zod";
import type { PlanEntry } from "@/lib/planner";
import type { Tables, TablesInsert } from "@/types/database";

const altSchema = z.record(z.string(), z.string()).catch({});

export function rowToEntry(row: Tables<"meal_plan_entries">): PlanEntry {
  return {
    dayIndex: row.day_index,
    slot: row.slot,
    recipeId: row.recipe_id,
    skipped: row.skipped,
    servings: row.servings,
    altChoices: altSchema.parse(row.alt_choices),
    locked: row.locked ?? false,
  };
}

export function entryToRow(planId: string, e: PlanEntry): TablesInsert<"meal_plan_entries"> {
  return {
    plan_id: planId,
    day_index: e.dayIndex,
    slot: e.slot,
    recipe_id: e.skipped ? null : e.recipeId,
    skipped: e.skipped,
    servings: e.servings,
    alt_choices: e.altChoices,
    locked: e.locked,
  };
}
