/** Display names: what the app shows. Free text (capitals, symbols, emoji), and not unique. */

export const DISPLAY_NAME_HINT = "Boleh huruf kapital, simbol, dan emoji. Maksimal 20 karakter.";

/** What people see on screen: an emoji counts as one. */
const MAX_CHARACTERS = 20;
/** What the database accepts (profiles_display_name_check). */
const MAX_CODE_POINTS = 64;

/**
 * Code points refused anywhere in a display name: control characters and line breaks, text-direction
 * controls, and characters that look empty. The same list as profiles_display_name_check in
 * supabase/migrations/0009_names_and_cooldowns.sql. The zero-width joiner (U+200D) and the variation
 * selectors are allowed, because emoji such as families and ❤️ need them.
 */
const BLOCKED: readonly (readonly [number, number])[] = [
  [0x0000, 0x001f],
  [0x007f, 0x009f],
  [0x00ad, 0x00ad],
  [0x034f, 0x034f],
  [0x061c, 0x061c],
  [0x115f, 0x1160],
  [0x17b4, 0x17b5],
  [0x180b, 0x180f],
  [0x200b, 0x200c],
  [0x200e, 0x200f],
  [0x2028, 0x202e],
  [0x2060, 0x206f],
  [0x2800, 0x2800],
  [0x3164, 0x3164],
  [0xfeff, 0xfeff],
  [0xffa0, 0xffa0],
  [0xfff9, 0xfffb],
];

const isBlocked = (codePoint: number) => BLOCKED.some(([from, to]) => codePoint >= from && codePoint <= to);

/** A letter, digit, symbol (emoji are symbols) or punctuation mark: something people can see. */
const VISIBLE = /[\p{L}\p{N}\p{S}\p{P}]/u;

/** What we store: every run of whitespace becomes one space, and the ends are trimmed. */
export function normalizeDisplayName(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

/**
 * Check a normalized display name. Runs on the server: Intl.Segmenter is missing in older Firefox, so
 * it is created here rather than when the module loads (the editor imports DISPLAY_NAME_HINT).
 */
export function validateDisplayName(name: string): string | undefined {
  if (!name) return "Nama tampilan tidak boleh kosong.";
  const codePoints = [...name];
  if (codePoints.some((ch) => isBlocked(ch.codePointAt(0)!))) return "Nama tampilan memuat karakter yang tidak bisa dipakai.";
  if (!VISIBLE.test(name)) return "Nama tampilan harus memuat huruf, angka, simbol, atau emoji.";
  const characters = [...new Intl.Segmenter("id", { granularity: "grapheme" }).segment(name)].length;
  if (characters > MAX_CHARACTERS) return "Nama tampilan maksimal 20 karakter.";
  if (codePoints.length > MAX_CODE_POINTS) return "Nama tampilan terlalu panjang.";
  return undefined;
}
