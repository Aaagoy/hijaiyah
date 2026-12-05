import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { Account } from "@/lib/auth/account";
import { supabaseEnv } from "./env";

export async function createClient() {
  // Supabase checks token expiry with Date.now(); render per request so prerendering never reaches it.
  await connection();
  const cookieStore = await cookies();
  const { url, anonKey } = supabaseEnv();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component: the proxy refreshes the session instead.
        }
      },
    },
  });
}

/** The signed-in user's id (verified JWT claims), or null. */
export async function currentUserId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return (data?.claims?.sub as string | undefined) ?? null;
}

/** The signed-in user's login email and sign-in methods (verified JWT claims), or null. */
export async function currentUserAccount(): Promise<Account | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  const providers = (claims.app_metadata as { providers?: unknown } | undefined)?.providers;
  return {
    email: (claims.email as string | undefined) ?? "",
    providers: Array.isArray(providers) ? providers.filter((p): p is string => typeof p === "string") : [],
  };
}

/** The signed-in user's login email (verified JWT claims), or null. */
export async function currentUserEmail(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return (data?.claims?.email as string | undefined) || null;
}
