import { beforeEach, describe, expect, it, vi } from "vitest";

// Supabase Auth, the email lookup and Next's redirect are the boundaries; parsing and messages are real.
const mocks = vi.hoisted(() => ({ signInWithPassword: vi.fn(), emailForUsername: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { signInWithPassword: mocks.signInWithPassword } }),
}));
vi.mock("@/lib/supabase/admin", () => ({ emailForUsername: mocks.emailForUsername }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

import { USERNAME_LOGIN_UNAVAILABLE, WRONG_LOGIN, WRONG_USERNAME_LOGIN } from "@/lib/auth/signup-result";
import { signIn } from "./actions";

function login(identifier: string, password = "rahasia123") {
  const form = new FormData();
  form.set("login", identifier);
  form.set("password", password);
  return signIn({}, form);
}

describe("signIn", () => {
  beforeEach(() => {
    mocks.signInWithPassword.mockReset().mockResolvedValue({ error: null });
    mocks.emailForUsername.mockReset().mockResolvedValue({ kind: "found", email: "rahasia@contoh.com" });
  });

  it("logs in with an email as typed, without looking anything up", async () => {
    await expect(login("  ahmad@contoh.com ")).rejects.toThrow("REDIRECT:/belajar");
    expect(mocks.signInWithPassword).toHaveBeenCalledWith({ email: "ahmad@contoh.com", password: "rahasia123" });
    expect(mocks.emailForUsername).not.toHaveBeenCalled();
  });

  it("logs in with a username through the email it belongs to", async () => {
    await expect(login("  Ahmad   Yusuf ")).rejects.toThrow("REDIRECT:/belajar");
    expect(mocks.emailForUsername).toHaveBeenCalledWith("Ahmad Yusuf");
    expect(mocks.signInWithPassword).toHaveBeenCalledWith({ email: "rahasia@contoh.com", password: "rahasia123" });
  });

  it("answers a wrong password for a username with the username message, never the email", async () => {
    mocks.signInWithPassword.mockResolvedValue({ error: { message: "Invalid login credentials" } });
    const state = await login("Ahmad Yusuf");
    expect(state).toEqual({ message: WRONG_USERNAME_LOGIN, values: { login: "Ahmad Yusuf" } });
    expect(JSON.stringify(state)).not.toContain("rahasia@contoh.com");
  });

  it("answers a username nobody has the same way, without trying to log in", async () => {
    mocks.emailForUsername.mockResolvedValue({ kind: "none" });
    expect(await login("ahmad yusuf")).toEqual({ message: WRONG_USERNAME_LOGIN, values: { login: "ahmad yusuf" } });
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
  });

  it("refuses a username that cannot exist without looking it up", async () => {
    expect((await login("ahmad!")).message).toBe(WRONG_USERNAME_LOGIN);
    expect(mocks.emailForUsername).not.toHaveBeenCalled();
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
  });

  it("says username login is not ready yet when the lookup is unavailable", async () => {
    mocks.emailForUsername.mockResolvedValue({ kind: "unavailable" });
    expect((await login("Ahmad Yusuf")).message).toBe(USERNAME_LOGIN_UNAVAILABLE);
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
  });

  it("keeps the email message for a wrong password with an email", async () => {
    mocks.signInWithPassword.mockResolvedValue({ error: { message: "Invalid login credentials" } });
    expect((await login("ahmad@contoh.com")).message).toBe(WRONG_LOGIN);
  });

  it("translates other errors on the username path too", async () => {
    mocks.signInWithPassword.mockResolvedValue({ error: { message: "Request rate limit reached" } });
    expect((await login("Ahmad Yusuf")).message).toBe("Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.");
  });

  it("asks for both fields before contacting Supabase", async () => {
    expect((await login("", "rahasia123")).message).toBe("Isi email/username dan password.");
    expect((await login("Ahmad Yusuf", "")).message).toBe("Isi email/username dan password.");
    expect(mocks.emailForUsername).not.toHaveBeenCalled();
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
  });
});
