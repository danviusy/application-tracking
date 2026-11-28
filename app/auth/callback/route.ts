import { createClient } from "@/lib/supabase/server";
import { NextResponse, type NextRequest } from "next/server";

// Google redirects here (via Supabase) with a one-time `code` we exchange for a session.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  // Only allow relative paths to avoid open redirects.
  let next = searchParams.get("next") ?? "/home";
  if (!next.startsWith("/") || next.startsWith("//")) next = "/home";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
    return NextResponse.redirect(
      `${origin}/auth/error?error=${encodeURIComponent(error.message)}`,
    );
  }

  const providerError =
    searchParams.get("error_description") ?? "No authorization code returned";
  return NextResponse.redirect(
    `${origin}/auth/error?error=${encodeURIComponent(providerError)}`,
  );
}
