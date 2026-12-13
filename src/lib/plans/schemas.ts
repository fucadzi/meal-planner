import { z } from "zod";
import { SLOTS } from "@/lib/planner";

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Nederīgs datums");

export const planSettingsSchema = z.object({
  /** 0 = minimise waste, 1 = more variety. */
  variety: z.number().min(0).max(1),
  excluded: z.array(z.string()),
  /** Date (YYYY-MM-DD) the user last marked this plan as "in use"; null = never. */
  usedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
});
export type PlanSettings = z.infer<typeof planSettingsSchema>;

export const DEFAULT_SETTINGS: PlanSettings = { variety: 0.25, excluded: [], usedAt: null };

export function parseSettings(raw: unknown): PlanSettings {
  const parsed = z
    .object({
      variety: z.number().optional(),
      excluded: z.array(z.string()).optional(),
      usedAt: z.string().optional(),
    })
    .safeParse(raw);
  if (!parsed.success) return DEFAULT_SETTINGS;
  const usedAt = planSettingsSchema.shape.usedAt.safeParse(parsed.data.usedAt ?? null);
  return planSettingsSchema.parse({
    variety: parsed.data.variety ?? DEFAULT_SETTINGS.variety,
    excluded: parsed.data.excluded ?? [],
    usedAt: usedAt.success ? usedAt.data : null,
  });
}

export const planName = z.string().trim().min(1).max(100);

export const createPlanInput = z.object({
  name: planName,
  days: z.number().int().min(1).max(31),
  persons: z.number().int().min(1).max(20),
  variety: z.number().min(0).max(1),
  excluded: z.array(z.uuid()),
  required: z.array(z.uuid()).default([]),
  includeIngredients: z.array(z.uuid()).default([]),
  excludeIngredients: z.array(z.uuid()).default([]),
});

export const entryInput = z
  .object({
    day_index: z.number().int().min(0).max(30),
    slot: z.enum(SLOTS),
    recipe_id: z.uuid().nullable(),
    skipped: z.boolean(),
    servings: z.number().positive().max(20),
    alt_choices: z.record(z.string(), z.string()),
    locked: z.boolean(),
  })
  .refine((e) => e.skipped || e.recipe_id !== null, { message: "Recipe required unless skipped" });

export const savePlanInput = z
  .object({
    planId: z.uuid(),
    days: z.number().int().min(1).max(31),
    persons: z.number().int().min(1).max(20),
    start_date: dateStr,
    entries: z.array(entryInput).max(31 * 4),
    score: z
      .object({
        totalWaste: z.number(),
        distinctIngredients: z.number(),
        total: z.number(),
      })
      .nullable(),
  })
  .superRefine((v, ctx) => {
    const seen = new Set<string>();
    v.entries.forEach((e, i) => {
      const key = `${e.day_index}:${e.slot}`;
      if (e.day_index >= v.days) {
        ctx.addIssue({ code: "custom", path: ["entries", i], message: "day_index out of range" });
      }
      if (seen.has(key)) ctx.addIssue({ code: "custom", path: ["entries", i], message: "duplicate slot" });
      seen.add(key);
    });
  });

export type SavePlanInput = z.infer<typeof savePlanInput>;
