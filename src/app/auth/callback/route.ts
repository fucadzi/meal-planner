import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // Copy seeded recipes/ingredients to this user (no-op if already done).
      const { error: cloneError } = await supabase.rpc("clone_seed_for_user");
      if (cloneError) console.error("clone_seed_for_user failed", cloneError.message);
      return NextResponse.redirect(`${origin}/`);
    }
  }
  return NextResponse.redirect(`${origin}/login?error=1`);
}
