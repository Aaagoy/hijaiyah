import { XP_PER_STAR, sublevelStars, xpDelta, type Stars } from "@/lib/game/progression";
import type { ItemSave } from "@/lib/practice/resume";

/**
 * Progress of a visitor without an account ("Coba tanpa akun"): best stars per item id, kept in the
 * browser tab until the visitor signs up or logs in, then saved to the account with record_item.
 */
export type GuestStars = Readonly<Record<string, Stars>>;

/** Most items one import may carry: well above the trial sublevels, so a tampered list stays small. */
const MAX_IMPORT = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isStars = (value: unknown): value is Stars => value === 1 || value === 2 || value === 3;
const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The stored progress; anything broken or unexpected counts as none. */
export function parseGuestStars(raw: string | null): GuestStars {
  if (!raw) return {};
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!isPlainObject(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([, stars]) => isStars(stars))) as GuestStars;
}

/** Progress after an item was read correctly: like an account, the best stars are kept. */
export function recordGuestItem(stars: GuestStars, itemId: string, newStars: number): GuestStars {
  const clamped = Math.min(3, Math.max(1, Math.round(newStars))) as Stars;
  return { ...stars, [itemId]: Math.max(stars[itemId] ?? 0, clamped) as Stars };
}

/** The result screen's numbers for one guest save, computed the way record_item computes them. */
export function guestItemSave(before: GuestStars, after: GuestStars, itemId: string, sublevelItemIds: string[]): ItemSave {
  const completed = sublevelItemIds.every((id) => after[id] !== undefined);
  return {
    ok: true,
    xpGained: xpDelta(before[itemId] ?? 0, after[itemId] ?? 0),
    totalXp: Object.values(after).reduce((sum, s) => sum + s, 0) * XP_PER_STAR,
    sublevelCompleted: completed,
    sublevelStars: completed ? sublevelStars(sublevelItemIds.map((id) => after[id])) : null,
  };
}

/** Guest progress as the progress rows /belajar reads from the database, for the items on the page. */
export function guestProgressRows(stars: GuestStars, items: { id: string; sublevel_id: string }[]) {
  const itemProgress = items.filter((i) => stars[i.id] !== undefined).map((i) => ({ item_id: i.id, best_stars: stars[i.id] }));
  const bySublevel = new Map<string, string[]>();
  for (const item of items) bySublevel.set(item.sublevel_id, [...(bySublevel.get(item.sublevel_id) ?? []), item.id]);
  const sublevelProgress = [...bySublevel]
    .filter(([, ids]) => ids.every((id) => stars[id] !== undefined))
    .map(([sublevel_id, ids]) => ({ sublevel_id, best_stars: sublevelStars(ids.map((id) => stars[id])) }));
  return { itemProgress, sublevelProgress };
}

/** What the server accepts from a guest import: item ids with 1 to 3 stars, at most MAX_IMPORT of them. */
export function guestImportEntries(input: unknown): [string, Stars][] {
  if (!isPlainObject(input)) return [];
  return Object.entries(input)
    .filter((entry): entry is [string, Stars] => UUID.test(entry[0]) && isStars(entry[1]))
    .slice(0, MAX_IMPORT);
}
