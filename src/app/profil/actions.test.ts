import { beforeEach, describe, expect, it, vi } from "vitest";

// Supabase and Next's cache are the external boundaries here; validation and messages are real.
const mocks = vi.hoisted(() => ({
  userId: vi.fn(),
  email: vi.fn(),
  account: vi.fn(),
  refresh: vi.fn(),
  check: vi.fn(),
  rpc: vi.fn(),
  updateUser: vi.fn(),
  ownProfile: vi.fn(),
  revalidate: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  currentUserId: mocks.userId,
  currentUserEmail: mocks.email,
  currentUserAccount: mocks.account,
  createClient: async () => ({
    rpc: mocks.rpc,
    auth: { updateUser: mocks.updateUser, refreshSession: mocks.refresh },
    // keepDefaultAvatar reads the caller's own row before a rename.
    from: () => ({ select: () => ({ maybeSingle: mocks.ownProfile }) }),
  }),
}));
vi.mock("@/lib/supabase/check-password", () => ({ checkPassword: mocks.check }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));

import { changeEmail, changePassword, createPassword, savePhoto, updateDisplayName, updateUsername } from "./actions";

/** How PostgREST reports a refusal raised in a database function. */
const refusal = (message: string, details: string | null = null) => ({ message, details, hint: null, code: "P0001" });
/** How PostgREST reports a function the database does not have yet (migration 0009 not run). */
const missingFunction = (name: string, parameter: string) => ({
  code: "PGRST202",
  message: `Could not find the function public.${name}(${parameter}) in the schema cache`,
  details: `Searched for the function public.${name} with parameter ${parameter} or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache.`,
  hint: null,
});
const UNTIL = "2026-12-09T07:30:00.123456+00:00";
const UNTIL_TEXT = "Rabu, 9 Desember 2026 pukul 14.30 WIB";

function submitDisplayName(value: string) {
  const form = new FormData();
  form.set("display_name", value);
  return updateDisplayName({ value: "nama lama" }, form);
}

describe("updateDisplayName", () => {
  beforeEach(() => {
    mocks.rpc.mockReset().mockImplementation(async (_fn: string, args: { p_display_name: string }) => ({ data: args.p_display_name, error: null }));
    mocks.revalidate.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("saves a display name with emoji, with the spaces tidied", async () => {
    expect(await submitDisplayName(" Ahmad   😎 ")).toEqual({ value: "Ahmad 😎", ok: true, message: "Nama tampilan tersimpan." });
    expect(mocks.rpc).toHaveBeenCalledWith("update_display_name", { p_display_name: "Ahmad 😎" });
    expect(mocks.revalidate).toHaveBeenCalled();
  });

  it("refuses an invalid name before contacting Supabase", async () => {
    expect(await submitDisplayName("   ")).toEqual({ value: "", message: "Nama tampilan tidak boleh kosong." });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("says when the display name can be changed again", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: refusal("display_name_cooldown", UNTIL) });
    expect(await submitDisplayName("Ahmad ★")).toEqual({
      value: "Ahmad ★",
      message: `Nama tampilan baru bisa diganti lagi pada ${UNTIL_TEXT}.`,
    });
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });

  it("still answers when the refusal carries no time", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: refusal("display_name_cooldown") });
    expect((await submitDisplayName("Ahmad ★")).message).toBe("Nama tampilan belum bisa diganti. Coba lagi nanti.");
  });

  it("explains a name the database refuses", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: refusal("display_name_invalid") });
    expect((await submitDisplayName("Ahmad")).message).toBe("Nama tampilan tidak bisa dipakai. Coba nama lain.");
  });

  it("reports other failures", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: "fetch failed", details: null, hint: null, code: "" } });
    expect((await submitDisplayName("Ahmad")).message).toBe("Gagal menyimpan nama tampilan. Coba lagi.");
  });

  it("says the display name cannot be changed yet before migration 0009", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: missingFunction("update_display_name", "p_display_name") });
    expect((await submitDisplayName("Ahmad ★")).message).toBe("Nama tampilan belum bisa diganti. Coba lagi nanti.");
  });
});

function submitUsername(value: string) {
  const form = new FormData();
  form.set("username", value);
  return updateUsername({ value: "nama_lama" }, form);
}

describe("updateUsername", () => {
  beforeEach(() => {
    mocks.ownProfile.mockReset().mockResolvedValue({ data: { username: "nama_lama", avatar: "huruf:ba" }, error: null });
    mocks.rpc.mockReset().mockImplementation(async (fn: string, args: { p_username?: string }) =>
      fn === "update_username" ? { data: args.p_username, error: null } : { data: null, error: null },
    );
    mocks.revalidate.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("keeps the capitals of the new username", async () => {
    expect(await submitUsername("  Ahmad   Yusuf ")).toEqual({ value: "Ahmad Yusuf", ok: true, message: "Username tersimpan." });
    expect(mocks.rpc).toHaveBeenCalledWith("update_username", { p_username: "Ahmad Yusuf" });
  });

  it("says when the username can be changed again", async () => {
    mocks.rpc.mockImplementation(async (fn: string) =>
      fn === "update_username" ? { data: null, error: refusal("username_cooldown", UNTIL) } : { data: null, error: null },
    );
    expect(await submitUsername("Ahmad Yusuf")).toEqual({
      value: "Ahmad Yusuf",
      message: `Username baru bisa diganti lagi pada ${UNTIL_TEXT}.`,
    });
  });
});

describe("savePhoto", () => {
  beforeEach(() => {
    mocks.rpc.mockReset();
    mocks.revalidate.mockReset();
    mocks.ownProfile.mockReset().mockResolvedValue({ data: { avatar: null }, error: null });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  /** Before 0009, set_photo is missing but the old set_avatar still accepts a photo in the user's folder. */
  const before0009 = (oldAvatarRefuses = false) =>
    mocks.rpc.mockImplementation(async (fn: string) => {
      if (fn === "set_photo") return { data: null, error: missingFunction("set_photo", "p_path") };
      return { data: null, error: oldAvatarRefuses ? refusal("avatar_invalid") : null };
    });

  it("keeps photo upload working before migration 0009, through the old avatar function", async () => {
    mocks.ownProfile.mockResolvedValue({ data: { avatar: "foto:u1/lama.webp" }, error: null });
    before0009();
    expect(await savePhoto("u1/baru.webp")).toEqual({ ok: true, previous: "u1/lama.webp" });
    expect(mocks.rpc).toHaveBeenCalledWith("set_avatar", { p_avatar: "foto:u1/baru.webp" });
    expect(mocks.revalidate).toHaveBeenCalled();
  });

  it("hands back no previous photo on that path when a letter was in use", async () => {
    mocks.ownProfile.mockResolvedValue({ data: { avatar: "huruf:ba" }, error: null });
    before0009();
    expect(await savePhoto("u1/baru.webp")).toEqual({ ok: true, previous: null });
  });

  it("reports a failure when the old avatar function refuses too", async () => {
    before0009(true);
    expect(await savePhoto("u1/baru.webp")).toEqual({ ok: false, message: "Gagal menyimpan foto profil. Coba lagi." });
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });

  it("saves the upload and hands back the previous photo, so its file can be deleted", async () => {
    mocks.rpc.mockResolvedValue({ data: "u1/lama.webp", error: null });
    expect(await savePhoto("u1/baru.webp")).toEqual({ ok: true, previous: "u1/lama.webp" });
    expect(mocks.rpc).toHaveBeenCalledWith("set_photo", { p_path: "u1/baru.webp" });
    expect(mocks.revalidate).toHaveBeenCalled();
  });

  it("returns no previous photo for the first upload", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    expect(await savePhoto("u1/baru.webp")).toEqual({ ok: true, previous: null });
  });

  it("says when a new photo can be uploaded again", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: refusal("photo_cooldown", UNTIL) });
    expect(await savePhoto("u1/baru.webp")).toEqual({ ok: false, message: `Foto baru bisa diupload lagi pada ${UNTIL_TEXT}.` });
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });

  it("reports other failures", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: refusal("avatar_invalid") });
    expect(await savePhoto("u2/x.webp")).toEqual({ ok: false, message: "Gagal menyimpan foto profil. Coba lagi." });
  });
});

function submit(password: string, confirm = password) {
  const form = new FormData();
  form.set("password", password);
  form.set("confirm", confirm);
  return createPassword({}, form);
}

describe("createPassword", () => {
  beforeEach(() => {
    mocks.userId.mockReset().mockResolvedValue("user-1");
    mocks.rpc.mockReset().mockResolvedValue({ data: false, error: null });
    mocks.updateUser.mockReset().mockResolvedValue({ error: null });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("saves the password, spaces included, for an account without one", async () => {
    expect((await submit(" rahasia 123 ")).ok).toBe(true);
    expect(mocks.updateUser).toHaveBeenCalledWith({ password: " rahasia 123 " });
  });

  it("never replaces an existing password", async () => {
    mocks.rpc.mockResolvedValue({ data: true, error: null });
    expect(await submit("rahasia123")).toEqual({ message: "Akun ini sudah punya password." });
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("saves nothing when it cannot check for an existing password", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: "function not found" } });
    expect(await submit("rahasia123")).toEqual({ message: "Gagal membuat password. Coba lagi." });
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("asks a signed-out user to log in again", async () => {
    mocks.userId.mockResolvedValue(null);
    expect(await submit("rahasia123")).toEqual({ message: "Sesi kamu sudah berakhir. Masuk lagi, lalu coba lagi." });
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("rejects mismatched passwords before contacting Supabase", async () => {
    expect((await submit("rahasia123", "rahasia124")).errors?.confirm).toBe("Kedua password tidak sama.");
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("explains why Supabase rejected the password", async () => {
    mocks.updateUser.mockResolvedValue({ error: { message: "Password update requires reauthentication" } });
    expect(await submit("rahasia123")).toEqual({
      message: "Demi keamanan, keluar lalu masuk lagi lewat Google. Setelah itu, coba lagi.",
    });
  });
});

function change(current: string, password: string, confirm = password) {
  const form = new FormData();
  form.set("current", current);
  form.set("password", password);
  form.set("confirm", confirm);
  return changePassword({}, form);
}

describe("changePassword", () => {
  beforeEach(() => {
    mocks.email.mockReset().mockResolvedValue("ahmad@contoh.com");
    mocks.check.mockReset().mockResolvedValue({ error: null });
    mocks.updateUser.mockReset().mockResolvedValue({ error: null });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("changes the password once the current one is confirmed", async () => {
    expect((await change("lama12345", "baru12345")).ok).toBe(true);
    expect(mocks.check).toHaveBeenCalledWith("ahmad@contoh.com", "lama12345");
    expect(mocks.updateUser).toHaveBeenCalledWith({ password: "baru12345" });
  });

  it("keeps the password when the current one is wrong", async () => {
    mocks.check.mockResolvedValue({ error: "Invalid login credentials" });
    expect(await change("salah1234", "baru12345")).toEqual({ errors: { current: "Password lama salah." } });
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("checks the form before contacting Supabase", async () => {
    expect((await change("sama12345", "sama12345")).errors?.password).toBe("Password baru harus berbeda dari password lama.");
    expect(mocks.check).not.toHaveBeenCalled();
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("asks a signed-out user to log in again", async () => {
    mocks.email.mockResolvedValue(null);
    expect(await change("lama12345", "baru12345")).toEqual({ message: "Sesi kamu sudah berakhir. Masuk lagi, lalu coba lagi." });
    expect(mocks.check).not.toHaveBeenCalled();
  });

  it("explains a check Supabase refused", async () => {
    mocks.check.mockResolvedValue({ error: "Request rate limit reached" });
    expect(await change("lama12345", "baru12345")).toEqual({ message: "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi." });
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("explains why Supabase rejected the new password", async () => {
    mocks.updateUser.mockResolvedValue({ error: { message: "New password should be different from the old password." } });
    expect(await change("lama12345", "baru12345")).toEqual({ message: "Password baru harus berbeda dari password lama." });
  });
});

describe("changeEmail", () => {
  const OLD = "tesakun@jhfgjhas.hjad";

  function submitEmail(email: string, current = "rahasia123") {
    const form = new FormData();
    form.set("email", email);
    form.set("current", current);
    return changeEmail({}, form);
  }

  beforeEach(() => {
    mocks.account.mockReset().mockResolvedValue({ email: OLD, providers: ["email"] });
    mocks.check.mockReset().mockResolvedValue({ error: null });
    mocks.updateUser
      .mockReset()
      .mockImplementation(async ({ email }: { email: string }) => ({ data: { user: { email: email.toLowerCase() } }, error: null }));
    mocks.refresh.mockReset().mockResolvedValue({ error: null });
    mocks.revalidate.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("changes the email once the current password is confirmed", async () => {
    expect(await submitEmail(" Baru@Gmail.com ")).toEqual({
      ok: true,
      email: "Baru@Gmail.com",
      message: "Email diganti ke baru@gmail.com. Pakai email ini atau username-mu untuk masuk.",
    });
    expect(mocks.check).toHaveBeenCalledWith(OLD, "rahasia123");
    expect(mocks.updateUser).toHaveBeenCalledWith({ email: "Baru@Gmail.com" });
    // The session still carries the old email until it is refreshed.
    expect(mocks.refresh).toHaveBeenCalled();
    expect(mocks.revalidate).toHaveBeenCalled();
  });

  it("keeps the email when the password is wrong", async () => {
    mocks.check.mockResolvedValue({ error: "Invalid login credentials" });
    expect(await submitEmail("baru@gmail.com", "salah1234")).toEqual({ email: "baru@gmail.com", errors: { current: "Password salah." } });
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("checks the form before contacting Supabase", async () => {
    expect((await submitEmail("baru@jhfgjhas.hjad")).errors?.email).toBe(
      "Pakai email dari penyedia umum seperti Gmail, Yahoo, Outlook, atau iCloud. Kalau email sekolah atau kantormu memakai Google, daftar lewat tombol Google.",
    );
    expect(mocks.check).not.toHaveBeenCalled();
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("leaves the email of an account that uses Google alone", async () => {
    mocks.account.mockResolvedValue({ email: "ahmad@gmail.com", providers: ["email", "google"] });
    expect(await submitEmail("baru@gmail.com")).toEqual({
      email: "baru@gmail.com",
      message: "Akun ini tersambung dengan Google, jadi emailnya mengikuti akun Google.",
    });
    expect(mocks.check).not.toHaveBeenCalled();
  });

  it("asks a signed-out user to log in again", async () => {
    mocks.account.mockResolvedValue(null);
    expect(await submitEmail("baru@gmail.com")).toEqual({ email: "baru@gmail.com", message: "Sesi kamu sudah berakhir. Masuk lagi, lalu coba lagi." });
    expect(mocks.check).not.toHaveBeenCalled();
  });

  it("says when another account already uses the new email", async () => {
    mocks.updateUser.mockResolvedValue({ data: { user: null }, error: { message: "A user with this email address has already been registered" } });
    expect(await submitEmail("dipakai@gmail.com")).toEqual({ email: "dipakai@gmail.com", errors: { email: "Email ini sudah dipakai akun lain." } });
  });

  it("does not report success when Supabase did not change the email yet", async () => {
    mocks.updateUser.mockResolvedValue({ data: { user: { email: OLD, new_email: "baru@gmail.com" } }, error: null });
    expect(await submitEmail("baru@gmail.com")).toEqual({ email: "baru@gmail.com", message: "Email belum bisa diganti saat ini. Coba lagi nanti." });
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });
});
