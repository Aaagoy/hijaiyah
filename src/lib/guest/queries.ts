import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { TrialContent } from "./home";

export type TrialLoad = { kind: "ready"; content: TrialContent } | { kind: "unavailable" };

/**
 * What a visitor without an account may try. "unavailable" when migration 0010 has not been run yet or no
 * sublevel is marked for the trial, so the page can point to signing up instead of failing.
 */
export async function loadTrial(): Promise<TrialLoad> {
  const supabase = await createClient();
  const [levels, sublevels] = await Promise.all([
    supabase.from("levels").select("id, key, ord, title, description, coming_soon"),
    supabase.from("sublevels").select("id, level_id, key, ord, title").eq("trial", true),
  ]);
  const failed = levels.error ?? sublevels.error;
  if (failed) {
    console.error("loadTrial failed — is supabase/migrations/0010_guest_trial.sql applied?", failed.message);
    return { kind: "unavailable" };
  }
  if (!levels.data?.length || !sublevels.data?.length) return { kind: "unavailable" };

  const items = await supabase
    .from("items")
    .select("id, sublevel_id")
    .in("sublevel_id", sublevels.data.map((s) => s.id));
  if (items.error) {
    console.error("loadTrial items failed:", items.error.message);
    return { kind: "unavailable" };
  }
  return { kind: "ready", content: { levels: levels.data, sublevels: sublevels.data, items: items.data ?? [] } };
}
