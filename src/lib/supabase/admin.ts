import "server-only";
import { createClient } from "@supabase/supabase-js";

export type EmailLookup = { kind: "found"; email: string } | { kind: "none" } | { kind: "unavailable" };

/**
 * The login email that belongs to a username, so a child can log in with the username.
 *
 * Runs only on the server, with the service role key: public.login_email is closed to everyone else,
 * because it would hand anyone a child's email address. The email is used for the login and never
 * sent to the browser. "unavailable" means the lookup cannot run yet (no key on this server, or
 * migration 0009 not applied), so the login form can say so instead of "wrong password".
 */
export async function emailForUsername(username: string): Promise<EmailLookup> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error("username login needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server");
    return { kind: "unavailable" };
  }

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  try {
    const { data, error } = await admin.rpc("login_email", { p_username: username });
    if (error) {
      console.error("login_email failed — is supabase/migrations/0009_names_and_cooldowns.sql applied?", error.message);
      return { kind: "unavailable" };
    }
    return typeof data === "string" && data ? { kind: "found", email: data } : { kind: "none" };
  } catch (e) {
    console.error("login_email request failed:", e instanceof Error ? e.message : String(e));
    return { kind: "unavailable" };
  }
}
