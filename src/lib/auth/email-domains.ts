/**
 * Email sign-ups are accepted only from these providers, to keep out accounts on made-up domains.
 * Google sign-ups are not limited. The same list is in supabase/migrations/0011_common_email_domains.sql: change both.
 */
export const COMMON_EMAIL_DOMAINS: readonly string[] = [
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.id",
  "ymail.com",
  "rocketmail.com",
  "outlook.com",
  "outlook.co.id",
  "hotmail.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "zoho.com",
  "gmx.com",
  "mail.com",
  "yandex.com",
];

const DOMAINS = new Set(COMMON_EMAIL_DOMAINS);

export const EMAIL_DOMAIN_RULE =
  "Pakai email dari penyedia umum seperti Gmail, Yahoo, Outlook, atau iCloud. Kalau email sekolah atau kantormu memakai Google, daftar lewat tombol Google.";
export const EMAIL_HINT = "Pakai email Gmail, Yahoo, Outlook, iCloud, atau penyedia umum lainnya.";

/** True when the part after the last "@" is exactly a listed domain, ignoring capitals. */
export function isCommonEmailDomain(email: string): boolean {
  return DOMAINS.has(email.slice(email.lastIndexOf("@") + 1).toLowerCase());
}
