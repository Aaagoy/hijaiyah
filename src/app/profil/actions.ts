"use server";

import { revalidatePath } from "next/cache";
import { SESSION_ENDED, translateAuthError } from "@/lib/auth/signup-result";
import { canChangeEmail } from "@/lib/auth/account";
import {
  USERNAME_RULE,
  hasErrors,
  normalizeUsername,
  validateEmailChange,
  validateNewPassword,
  validatePasswordChange,
  validateUsername,
  type EmailChangeErrors,
  type PasswordChangeErrors,
} from "@/lib/auth/validation";
import { defaultLetterKey, photoPath } from "@/lib/profile/avatar";
import { formatWib, untilFromDetail } from "@/lib/profile/cooldown";
import { normalizeDisplayName, validateDisplayName } from "@/lib/profile/display-name";
import { checkPassword } from "@/lib/supabase/check-password";
import { createClient, currentUserAccount, currentUserEmail, currentUserId } from "@/lib/supabase/server";

export interface UsernameState {
  value: string;
  ok?: boolean;
  message?: string;
}

export interface DisplayNameState {
  value: string;
  ok?: boolean;
  message?: string;
}

export type SavePhotoResult = { ok: true; previous: string | null } | { ok: false; message: string };

/** PostgREST's code for a function the database does not have yet: migration 0009 has not been run. */
const MISSING_FUNCTION = "PGRST202";

/**
 * The message for a change refused by the 7-day limit. The database puts the moment a change is allowed
 * again in the refusal's detail; without it, the child still learns to try later.
 */
function cooldownMessage(details: string | null | undefined, allowedAgain: (when: string) => string, later: string) {
  const until = untilFromDetail(details);
  return until ? allowedAgain(formatWib(until)) : later;
}

/**
 * The default letter avatar is derived from the username, so renaming would change it.
 * Before a rename, store that letter explicitly so the picture stays the same.
 */
async function keepDefaultAvatar(supabase: Awaited<ReturnType<typeof createClient>>) {
  // RLS only returns the caller's own profile row.
  const { data, error } = await supabase.from("profiles").select("username, avatar").maybeSingle();
  if (error || !data) {
    if (error) console.error("profile lookup before rename failed:", error.message);
    return;
  }
  if (data.avatar) return;
  const { error: pinError } = await supabase.rpc("set_avatar", { p_avatar: `huruf:${defaultLetterKey(data.username)}` });
  if (pinError) console.error("keeping default avatar failed:", pinError.message);
}

export async function updateUsername(_prev: UsernameState, form: FormData): Promise<UsernameState> {
  const value = normalizeUsername(String(form.get("username") ?? ""));
  const invalid = validateUsername(value);
  if (invalid) return { value, message: invalid };

  const supabase = await createClient();
  await keepDefaultAvatar(supabase);
  const { data, error } = await supabase.rpc("update_username", { p_username: value });
  if (error) {
    if (error.message.includes("username_taken")) return { value, message: "Username sudah dipakai. Coba yang lain." };
    if (error.message.includes("username_invalid")) return { value, message: USERNAME_RULE };
    if (error.message.includes("username_cooldown")) {
      const message = cooldownMessage(
        error.details,
        (when) => `Username baru bisa diganti lagi pada ${when}.`,
        "Username belum bisa diganti. Coba lagi nanti.",
      );
      return { value, message };
    }
    console.error("update_username failed:", error.message);
    return { value, message: "Gagal menyimpan username. Coba lagi." };
  }
  revalidatePath("/", "layout");
  return { value: data as string, ok: true, message: "Username tersimpan." };
}

/** Change the display name: free text that may match other children's, at most once every 7 days. */
export async function updateDisplayName(_prev: DisplayNameState, form: FormData): Promise<DisplayNameState> {
  const value = normalizeDisplayName(String(form.get("display_name") ?? ""));
  const invalid = validateDisplayName(value);
  if (invalid) return { value, message: invalid };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("update_display_name", { p_display_name: value });
  if (error) {
    if (error.message.includes("display_name_cooldown")) {
      const message = cooldownMessage(
        error.details,
        (when) => `Nama tampilan baru bisa diganti lagi pada ${when}.`,
        "Nama tampilan belum bisa diganti. Coba lagi nanti.",
      );
      return { value, message };
    }
    if (error.message.includes("display_name_invalid")) return { value, message: "Nama tampilan tidak bisa dipakai. Coba nama lain." };
    if (error.code === MISSING_FUNCTION) {
      console.error("update_display_name missing — run supabase/migrations/0009_names_and_cooldowns.sql");
      return { value, message: "Nama tampilan belum bisa diganti. Coba lagi nanti." };
    }
    console.error("update_display_name failed:", error.message);
    return { value, message: "Gagal menyimpan nama tampilan. Coba lagi." };
  }
  revalidatePath("/", "layout");
  return { value: data as string, ok: true, message: "Nama tampilan tersimpan." };
}

/**
 * Make a just-uploaded photo the saved photo and the avatar, at most once every 7 days. Returns the
 * previous photo's path, so the browser can delete that file once the new one is in use.
 */
export async function savePhoto(path: string): Promise<SavePhotoResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_photo", { p_path: path });
  if (error) {
    if (error.message.includes("photo_cooldown")) {
      const message = cooldownMessage(
        error.details,
        (when) => `Foto baru bisa diupload lagi pada ${when}.`,
        "Foto baru belum bisa diupload. Coba lagi nanti.",
      );
      return { ok: false, message };
    }
    if (error.code === MISSING_FUNCTION) return savePhotoBefore0009(supabase, path);
    console.error("set_photo failed:", error.message);
    return { ok: false, message: "Gagal menyimpan foto profil. Coba lagi." };
  }
  revalidatePath("/", "layout");
  return { ok: true, previous: (data as string | null) ?? null };
}

/**
 * Until migration 0009 runs there is no saved photo and no limit: the upload becomes the avatar through
 * the old set_avatar, and the previous photo (when the avatar was one) is handed back for deletion, as
 * before. Without this, photo upload would stop working between deploying and running the migration.
 */
async function savePhotoBefore0009(supabase: Awaited<ReturnType<typeof createClient>>, path: string): Promise<SavePhotoResult> {
  console.error("set_photo missing — run supabase/migrations/0009_names_and_cooldowns.sql; saving through set_avatar");
  // RLS only returns the caller's own profile row.
  const { data: own } = await supabase.from("profiles").select("avatar").maybeSingle();
  const { error } = await supabase.rpc("set_avatar", { p_avatar: `foto:${path}` });
  if (error) {
    console.error("set_avatar failed:", error.message);
    return { ok: false, message: "Gagal menyimpan foto profil. Coba lagi." };
  }
  revalidatePath("/", "layout");
  return { ok: true, previous: photoPath(own?.avatar ?? null) };
}

/** Use a hijaiyah letter or the saved photo as the avatar. Allowed at any time. */
export async function chooseAvatar(avatar: string): Promise<{ ok: boolean; message?: string }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_avatar", { p_avatar: avatar });
  if (error) {
    console.error("set_avatar failed:", error.message);
    return { ok: false, message: "Gagal menyimpan foto profil. Coba lagi." };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export interface PasswordState {
  ok?: boolean;
  errors?: Partial<PasswordChangeErrors>;
  message?: string;
}

/**
 * Create a password for an account without one, so its owner can also log in with email.
 * Supabase keeps this session and signs out the account's other devices.
 */
export async function createPassword(_prev: PasswordState, form: FormData): Promise<PasswordState> {
  const password = String(form.get("password") ?? "");
  const errors = validateNewPassword({ password, confirm: String(form.get("confirm") ?? "") });
  if (hasErrors(errors)) return { errors };
  if (!(await currentUserId())) return { message: SESSION_ENDED };

  const supabase = await createClient();
  const { data: exists, error: checkError } = await supabase.rpc("has_password");
  if (checkError) {
    console.error("has_password failed:", checkError.message);
    return { message: "Gagal membuat password. Coba lagi." };
  }
  if (exists) return { message: "Akun ini sudah punya password." };

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    console.error("creating a password failed:", error.message);
    return { message: translateAuthError(error.message) };
  }
  revalidatePath("/profil");
  return { ok: true, message: "Password dibuat. Sekarang kamu bisa masuk dengan email atau Google. Perangkat lain perlu masuk lagi." };
}

/**
 * Change an existing password. The current one is required, so someone using a device that was
 * left logged in cannot lock the owner out. Supabase keeps this session and signs out the others.
 */
export async function changePassword(_prev: PasswordState, form: FormData): Promise<PasswordState> {
  const current = String(form.get("current") ?? "");
  const password = String(form.get("password") ?? "");
  const errors = validatePasswordChange({ current, password, confirm: String(form.get("confirm") ?? "") });
  if (hasErrors(errors)) return { errors };
  const email = await currentUserEmail();
  if (!email) return { message: SESSION_ENDED };

  const check = await checkPassword(email, current);
  if (check.error) {
    if (/invalid login credentials/i.test(check.error)) return { errors: { current: "Password lama salah." } };
    console.error("checking the current password failed:", check.error);
    return { message: translateAuthError(check.error) };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    console.error("changing the password failed:", error.message);
    return { message: translateAuthError(error.message) };
  }
  return { ok: true, message: "Password diganti. Perangkat lain perlu masuk lagi." };
}

export interface EmailState {
  ok?: boolean;
  errors?: Partial<EmailChangeErrors>;
  message?: string;
  /** What the user typed, shown again in the form. */
  email?: string;
}

/**
 * Change the login email of an email account. The current password is required, so someone using a
 * device that was left logged in cannot take the account over. Email confirmation is off, so Supabase
 * changes the email at once without sending anything.
 */
export async function changeEmail(_prev: EmailState, form: FormData): Promise<EmailState> {
  const email = String(form.get("email") ?? "").trim();
  const current = String(form.get("current") ?? "");
  const account = await currentUserAccount();
  if (!account) return { email, message: SESSION_ENDED };
  if (!canChangeEmail(account)) return { email, message: "Akun ini tersambung dengan Google, jadi emailnya mengikuti akun Google." };
  const errors = validateEmailChange({ email, current, currentEmail: account.email });
  if (hasErrors(errors)) return { email, errors };

  const check = await checkPassword(account.email, current);
  if (check.error) {
    if (/invalid login credentials/i.test(check.error)) return { email, errors: { current: "Password salah." } };
    console.error("checking the password before an email change failed:", check.error);
    return { email, message: translateAuthError(check.error) };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.updateUser({ email });
  if (error) {
    if (/already (been )?registered|already exists/i.test(error.message)) {
      return { email, errors: { email: "Email ini sudah dipakai akun lain." } };
    }
    console.error("changing the email failed:", error.message);
    return { email, message: translateAuthError(error.message) };
  }
  const saved = data.user?.email ?? "";
  if (saved.toLowerCase() !== email.toLowerCase()) {
    // With "Confirm email" on, Supabase waits for a confirmation link that this app never sends.
    console.error("the email change was not applied at once: is Confirm email off in Supabase?", data.user?.new_email);
    return { email, message: "Email belum bisa diganti saat ini. Coba lagi nanti." };
  }
  // The session's JWT still holds the old email until it is refreshed.
  const { error: refreshError } = await supabase.auth.refreshSession();
  if (refreshError) console.error("refreshing the session after an email change failed:", refreshError.message);
  revalidatePath("/profil");
  revalidatePath("/belajar");
  return { ok: true, email, message: `Email diganti ke ${saved}. Pakai email ini atau username-mu untuk masuk.` };
}
