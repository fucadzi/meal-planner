import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/types/database";

// Integration test against the real project. Run: RLS_TEST=1 pnpm test
function loadEnvLocal(): void {
  const file = path.join(process.cwd(), ".env.local");
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
}
loadEnvLocal();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const enabled = process.env.RLS_TEST === "1" && !!url && !!publishable && !!serviceKey;

type Db = SupabaseClient<Database>;

describe.skipIf(!enabled)("RLS", () => {
  const password = `Pw-${randomUUID()}`;
  const emails = [`rls-a-${randomUUID()}@example.test`, `rls-b-${randomUUID()}@example.test`];
  const ids: string[] = [];
  const clients: Db[] = [];
  let admin: Db;

  beforeAll(async () => {
    admin = createClient<Database>(url!, serviceKey!, { auth: { persistSession: false } });
    for (const email of emails) {
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (error || !data.user) throw error ?? new Error("createUser failed");
      ids.push(data.user.id);
      const c = createClient<Database>(url!, publishable!, { auth: { persistSession: false } });
      const { error: signInError } = await c.auth.signInWithPassword({ email, password });
      if (signInError) throw signInError;
      clients.push(c);
    }
  });

  afterAll(async () => {
    for (const id of ids) await admin.auth.admin.deleteUser(id);
  });

  it("user B cannot read user A's plan", async () => {
    const [a, b] = clients;
    const { data: plan, error } = await a
      .from("meal_plans")
      .insert({ user_id: ids[0], start_date: "2026-12-14", days: 7 })
      .select()
      .single();
    expect(error).toBeNull();
    expect(plan).not.toBeNull();

    const { data: seenByB } = await b.from("meal_plans").select("id").eq("id", plan!.id);
    expect(seenByB).toEqual([]);

    const { error: writeError, data: updated } = await b
      .from("meal_plans")
      .update({ name: "hacked" })
      .eq("id", plan!.id)
      .select();
    expect(writeError).toBeNull();
    expect(updated).toEqual([]);
  });

  it("clone_seed_for_user copies seed once, only for the caller", async () => {
    const [a, b] = clients;
    expect((await a.rpc("clone_seed_for_user")).error).toBeNull();
    expect((await a.rpc("clone_seed_for_user")).error).toBeNull(); // idempotent

    const own = await a.from("recipes").select("id", { count: "exact", head: true }).eq("user_id", ids[0]);
    expect(own.count).toBe(47);

    const aRecipesSeenByB = await b.from("recipes").select("id", { count: "exact", head: true }).eq("user_id", ids[0]);
    expect(aRecipesSeenByB.count).toBe(0);
  });
});
