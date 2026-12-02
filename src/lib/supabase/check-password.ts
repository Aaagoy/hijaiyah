import { createClient } from "@supabase/supabase-js";
import { supabaseEnv } from "./env";

/**
 * Check a user's current password with Supabase Auth, which rate-limits login attempts.
 * The check logs in on a separate client that keeps its session in memory only, then revokes that
 * session, so the browser's own session is not touched.
 */
export async function checkPassword(email: string, password: string): Promise<{ error: string | null }> {
  const { url, anonKey } = supabaseEnv();
  const probe = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error } = await probe.auth.signInWithPassword({ email, password });
  if (error) return { error: error.message };
  const { error: signOutError } = await probe.auth.signOut({ scope: "local" });
  if (signOutError) console.error("revoking the password check session failed:", signOutError.message);
  return { error: null };
}
