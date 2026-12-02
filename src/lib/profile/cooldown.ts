/**
 * The 7-day limits on changing the username, the display name and the uploaded photo. The database
 * enforces them (migration 0009); these helpers only tell the child when a change is possible again.
 */

const COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * When a change is allowed again, or null when it is allowed now. Same rule as the database: limited
 * while the last change is less than 7 days old. Test accounts are never limited, and a time that cannot
 * be read leaves the decision to the database.
 */
export function nextChangeAt(changedAt: string | null, isTester: boolean, now: Date = new Date()): Date | null {
  if (!changedAt || isTester) return null;
  const until = new Date(new Date(changedAt).getTime() + COOLDOWN_MS);
  return until.getTime() > now.getTime() ? until : null;
}

// The server runs in UTC, but the children are in Indonesia.
const DAY = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const TIME = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** For example "Rabu, 9 Desember 2026 pukul 14.30 WIB". */
export function formatWib(date: Date): string {
  return `${DAY.format(date)} pukul ${TIME.format(date)} WIB`;
}

/** The moment in a refusal's detail (ISO 8601 from the database), or null when there is none. */
export function untilFromDetail(detail: string | null | undefined): Date | null {
  if (!detail) return null;
  const date = new Date(detail);
  return Number.isNaN(date.getTime()) ? null : date;
}
