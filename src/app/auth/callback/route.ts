import { NextResponse, type NextRequest } from "next/server";
import { oauthFailure } from "@/lib/auth/login-notice";
import { createClient } from "@/lib/supabase/server";

/** Where Supabase sends the browser after the Google screen. */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  // const to = (path: string) => NextResponse.redirect(new URL(path, request.url));
  const to = (path: string) => {
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto") ?? "https";
  const isLocalEnv = process.env.NODE_ENV === "development";

  const base =
    !isLocalEnv && forwardedHost
      ? `${forwardedProto}://${forwardedHost}`
      : request.url;

  return NextResponse.redirect(new URL(path, base));
};

  const error = searchParams.get("error");
  const code = searchParams.get("code");
  if (error || !code) {
    const failure = oauthFailure(error);
    if (failure === "gagal") console.error("Google login failed:", error, searchParams.get("error_description"));
    return to(`/masuk?google=${failure}`);
  }

  const supabase = await createClient();
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) {
    console.error("Google code exchange failed:", exchangeError.message);
    return to("/masuk?google=gagal");
  }
  return to("/belajar");
}
