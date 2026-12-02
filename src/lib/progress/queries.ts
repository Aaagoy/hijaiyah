import "server-only";
import { redirect } from "next/navigation";
import { photoPath } from "@/lib/profile/avatar";
import { createClient } from "@/lib/supabase/server";
import { buildHomeModel, type HomeLevel } from "./home-model";

/** Field names match the `profiles` columns, so a row can be returned as it is. */
export interface Profile {
  id: string;
  /** Unique, case-sensitive, used to log in. The default letter avatar is derived from it. */
  username: string;
  /** What the app shows: free text (capitals, symbols, emoji), not unique. */
  display_name: string;
  xp: number;
  /** 'huruf:<key>', 'foto:<path>' or null (default letter). */
  avatar: string | null;
  /** The last uploaded photo's path, kept while a letter avatar is in use. */
  photo: string | null;
  /** Test accounts are not limited to one change a week. */
  is_tester: boolean;
  /** When each was last changed (ISO 8601), for the 7-day limits; null = not changed yet. */
  username_changed_at: string | null;
  display_name_changed_at: string | null;
  photo_uploaded_at: string | null;
}

const PROFILE_COLUMNS =
  "id, username, display_name, xp, avatar, photo, is_tester, username_changed_at, display_name_changed_at, photo_uploaded_at";

/** The signed-in user's profile; redirects to /masuk when there is none. */
export async function requireProfile(): Promise<Profile> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub as string | undefined;
  if (!userId) redirect("/masuk");
  const { data, error } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", userId).single();
  if (data) return data;
  if (error?.message.includes("does not exist")) {
    // Migration 0009 not applied yet. Keep the app usable (redirecting would loop: /masuk sends a
    // signed-in user back here), with the username standing in for the display name.
    console.error("profiles columns missing — run supabase/migrations/0009_names_and_cooldowns.sql:", error.message);
    const { data: basic } = await supabase.from("profiles").select("id, username, xp, avatar").eq("id", userId).single();
    if (basic) {
      return {
        ...basic,
        display_name: basic.username,
        photo: photoPath(basic.avatar),
        is_tester: false,
        username_changed_at: null,
        display_name_changed_at: null,
        photo_uploaded_at: null,
      };
    }
  }
  redirect("/masuk");
}

/** The signed-in user's login email, and whether the account has a password (null: unknown). */
export async function loadLogin(): Promise<{ email: string; hasPassword: boolean | null }> {
  const supabase = await createClient();
  const [{ data: claims }, { data, error }] = await Promise.all([supabase.auth.getClaims(), supabase.rpc("has_password")]);
  const email = (claims?.claims?.email as string | undefined) ?? "";
  if (error) {
    // Without the check (e.g. migration 0008 not applied yet) the right form is unknown, so none is shown.
    console.error("has_password failed — is supabase/migrations/0008_has_password.sql applied?", error.message);
    return { email, hasPassword: null };
  }
  return { email, hasPassword: Boolean(data) };
}

/** Whether the signed-in user is a test account (profiles.is_tester, set only in the SQL editor). */
async function isTester(supabase: Awaited<ReturnType<typeof createClient>>): Promise<boolean> {
  // RLS only returns the caller's own profile row.
  const { data, error } = await supabase.from("profiles").select("is_tester").maybeSingle();
  if (error) {
    // Migration 0006 not applied yet: behave like a normal account.
    if (!error.message.includes("is_tester")) console.error("is_tester lookup failed:", error.message);
    return false;
  }
  return Boolean(data?.is_tester);
}

export async function loadHome(): Promise<HomeLevel[]> {
  const supabase = await createClient();
  const [levels, sublevels, items, itemProgress, sublevelProgress] = await Promise.all([
    supabase.from("levels").select("id, key, ord, title, description, coming_soon"),
    supabase.from("sublevels").select("id, level_id, key, ord, title"),
    supabase.from("items").select("id, sublevel_id"),
    supabase.from("item_progress").select("item_id, best_stars"),
    supabase.from("sublevel_progress").select("sublevel_id, best_stars"),
  ]);
  const failed = [levels, sublevels, items, itemProgress, sublevelProgress].find((r) => r.error);
  if (failed?.error) throw new Error(`Gagal memuat data belajar: ${failed.error.message}`);
  return buildHomeModel({
    unlockAll: await isTester(supabase),
    levels: levels.data ?? [],
    sublevels: sublevels.data ?? [],
    items: items.data ?? [],
    itemProgress: itemProgress.data ?? [],
    sublevelProgress: sublevelProgress.data ?? [],
  });
}
