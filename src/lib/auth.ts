import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Returns the Supabase client and the signed-in user, or redirects to /login. */
export async function requireUser() {
  // Opt into request-time rendering before the auth client reads Date.now().
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}
