export type SignupOutcome =
  | { kind: "session" }
  | { kind: "confirm" }
  | { kind: "username-taken" }
  | { kind: "error"; message: string };

interface SignupData {
  session: unknown | null;
  user: { identities?: unknown[] | null } | null;
}

// Accounts that have used Google have no password until their owner creates one in /profil,
// so both messages mention the Google button.
const EMAIL_TAKEN = "Email ini sudah terdaftar. Silakan masuk, atau pakai tombol Google kalau pernah masuk lewat Google.";
export const WRONG_LOGIN =
  "Email atau password salah. Kalau pernah masuk lewat Google, pakai tombol Google. Setelah itu, kamu bisa membuat password di Profil.";
// Usernames are case-sensitive, and phone keyboards often capitalize the first letter, so say so.
// The same message covers a username nobody has, so the form never tells which one was wrong.
export const WRONG_USERNAME_LOGIN =
  "Username atau password salah. Huruf besar dan kecil harus sama persis. Kalau pernah masuk lewat Google, pakai tombol Google. Setelah itu, kamu bisa membuat password di Profil.";
export const USERNAME_LOGIN_UNAVAILABLE = "Masuk dengan username belum bisa dipakai. Masuk dengan email dulu.";
export const SESSION_ENDED = "Sesi kamu sudah berakhir. Masuk lagi, lalu coba lagi.";

/** Translate an auth error message from Supabase into Indonesian copy. */
export function translateAuthError(message: string): string {
  if (/already registered/i.test(message)) return EMAIL_TAKEN;
  if (/invalid login credentials/i.test(message)) return WRONG_LOGIN;
  if (/email not confirmed/i.test(message)) return "Email belum dikonfirmasi. Cek kotak masuk email kamu.";
  if (/rate limit/i.test(message)) return "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.";
  if (/session.*(missing|does not exist)/i.test(message)) return SESSION_ENDED;
  // Before the general password case: this message also contains "password".
  if (/reauthentication/i.test(message)) return "Demi keamanan, keluar lalu masuk lagi lewat Google. Setelah itu, coba lagi.";
  if (/different from the old password/i.test(message)) return "Password baru harus berbeda dari password lama.";
  if (/password/i.test(message)) return "Password ditolak: terlalu pendek atau terlalu mudah ditebak. Gunakan password lain.";
  if (/email address .*invalid|invalid email/i.test(message)) return "Alamat email ditolak. Gunakan alamat email lain yang aktif.";
  if (/sending .*email/i.test(message)) return "Email konfirmasi gagal dikirim. Coba lagi beberapa saat lagi.";
  if (/signups? not allowed|signup.*disabled/i.test(message)) return "Pendaftaran sedang ditutup.";
  return "Terjadi kesalahan. Coba lagi sebentar lagi.";
}

/** Interpret the result of supabase.auth.signUp. */
export function signupOutcome(data: SignupData | null, error: { message: string } | null): SignupOutcome {
  // The profile trigger fails on a duplicate username (two signups racing for the same name).
  if (error && /database error saving new user/i.test(error.message)) return { kind: "username-taken" };
  if (error) {
    // Keep the original text in the server log: the user only sees the Indonesian summary.
    console.error("signUp failed:", error.message);
    return { kind: "error", message: translateAuthError(error.message) };
  }
  // With email confirmation on, an already-registered email returns a user without identities.
  if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return { kind: "error", message: EMAIL_TAKEN };
  }
  return data?.session ? { kind: "session" } : { kind: "confirm" };
}
