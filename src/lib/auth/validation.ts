import { EMAIL_DOMAIN_RULE, isCommonEmailDomain } from "./email-domains";

export const USERNAME_RULE = "Username hanya boleh huruf, angka, garis bawah (_), dan spasi di antara kata.";
export const USERNAME_HINT = "Huruf, angka, garis bawah (_), dan spasi; 3–20 karakter. Huruf besar dan kecil dibedakan saat masuk.";

export interface SignupInput {
  username: string;
  email: string;
  password: string;
}

export type SignupErrors = Record<keyof SignupInput, string | undefined>;

/** Words of letters, digits or "_", separated by single spaces. Capitals count: "Ahmad" and "ahmad" differ. */
const USERNAME_PATTERN = /^[A-Za-z0-9_]+( [A-Za-z0-9_]+)*$/;

/** What we store: trimmed, inner whitespace collapsed to one space, capitals kept. */
export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

export function validateUsername(username: string): string | undefined {
  if (username.length < 3) return "Username minimal 3 karakter.";
  if (username.length > 20) return "Username maksimal 20 karakter.";
  if (!USERNAME_PATTERN.test(username)) return USERNAME_RULE;
  return undefined;
}

/** Supabase rejects longer passwords. The limit is in bytes, so it is not always 72 characters. */
const MAX_PASSWORD_BYTES = 72;

function validatePassword(password: string): string | undefined {
  if (password.length < 8) return "Password minimal 8 karakter.";
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) return "Password terlalu panjang.";
  return undefined;
}

function validateEmail(email: string): string | undefined {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Format email tidak valid.";
  if (!isCommonEmailDomain(email)) return EMAIL_DOMAIN_RULE;
  return undefined;
}

export function validateSignup(input: SignupInput): SignupErrors {
  return {
    username: validateUsername(input.username),
    email: validateEmail(input.email),
    password: validatePassword(input.password),
  };
}

export type EmailChangeErrors = Record<"email" | "current", string | undefined>;

/** A new login email follows the sign-up rules and must differ from the current one. */
export function validateEmailChange(input: { email: string; current: string; currentEmail: string }): EmailChangeErrors {
  const same = input.email.toLowerCase() === input.currentEmail.toLowerCase();
  return {
    email: same ? "Email baru sama dengan email sekarang." : validateEmail(input.email),
    current: input.current ? undefined : "Isi password saat ini.",
  };
}

export type NewPasswordErrors = Record<"password" | "confirm", string | undefined>;

export function validateNewPassword(input: { password: string; confirm: string }): NewPasswordErrors {
  return {
    password: validatePassword(input.password),
    confirm: input.confirm === input.password ? undefined : "Kedua password tidak sama.",
  };
}

export type PasswordChangeErrors = Record<"current" | "password" | "confirm", string | undefined>;

export function validatePasswordChange(input: { current: string; password: string; confirm: string }): PasswordChangeErrors {
  const errors = { current: input.current ? undefined : "Isi password lama.", ...validateNewPassword(input) };
  if (!errors.password && input.current && input.password === input.current) {
    errors.password = "Password baru harus berbeda dari password lama.";
  }
  return errors;
}

export const hasErrors =(errors: Record<string, string | undefined>) => Object.values(errors).some(Boolean);
