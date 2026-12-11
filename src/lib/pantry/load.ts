import type { createClient } from "@/lib/supabase/server";
import type { PantryRow } from "./stock";

type Db = Awaited<ReturnType<typeof createClient>>;

export async function loadPantry(supabase: Db, userId: string): Promise<PantryRow[]> {
  const { data, error } = await supabase
    .from("pantry_items")
    .select("id, ingredient_id, quantity, is_opened, expires_on, updated_at")
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  return data.map((r) => ({
    id: r.id,
    ingredientId: r.ingredient_id,
    quantity: r.quantity,
    isOpened: r.is_opened,
    expiresOn: r.expires_on,
    updatedAt: r.updated_at,
  }));
}
