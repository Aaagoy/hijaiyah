import { buildHomeModel, type HomeLevel, type LevelRecord, type SublevelRecord } from "@/lib/progress/home-model";
import { guestProgressRows, type GuestStars } from "./progress";

/** What visitors may read: every level, and only the trial sublevels with their items. */
export interface TrialContent {
  levels: LevelRecord[];
  sublevels: SublevelRecord[];
  items: { id: string; sublevel_id: string }[];
}

/**
 * The trial sublevels as cards, with the guest's progress. They open one after another, as in an account,
 * so progress moved to an account later never shows a completed sublevel behind a locked one.
 */
export function guestHomeLevels(content: TrialContent, stars: GuestStars): HomeLevel[] {
  return buildHomeModel({ ...content, ...guestProgressRows(stars, content.items) }).filter((l) => l.sublevels.length > 0);
}
