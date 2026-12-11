"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import type { ActionResult } from "@/lib/schemas";

const pantryInput = z.object({
  id: z.uuid().optional(),
  ingredient_id: z.uuid(),
  quantity: z.number().positive().max(1_000_000),
  is_opened: z.boolean(),
  expires_on: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
});

export async function savePantryItem(input: unknown): Promise<ActionResult> {
  const parsed = pantryInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const v = parsed.data;
  const { supabase, user } = await requireUser();

  const row = {
    ingredient_id: v.ingredient_id,
    quantity: v.quantity,
    is_opened: v.is_opened,
    expires_on: v.expires_on,
    updated_at: new Date().toISOString(),
  };
  const { error } = v.id
    ? await supabase.from("pantry_items").update(row).eq("id", v.id).eq("user_id", user.id)
    : await supabase.from("pantry_items").insert({ ...row, user_id: user.id });
  if (error) return { ok: false, error: "generic" };

  revalidatePath("/pantry");
  return { ok: true, data: undefined };
}

export async function deletePantryItem(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "invalid" };
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("pantry_items").delete().eq("id", id).eq("user_id", user.id);
  if (error) return { ok: false, error: "generic" };
  revalidatePath("/pantry");
  return { ok: true, data: undefined };
}
