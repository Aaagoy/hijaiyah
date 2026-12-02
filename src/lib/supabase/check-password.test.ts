import { beforeEach, describe, expect, it, vi } from "vitest";

// Supabase Auth is the external boundary: only its client is replaced.
const mocks = vi.hoisted(() => ({ createClient: vi.fn(), signIn: vi.fn(), signOut: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: mocks.createClient }));

import { checkPassword } from "./check-password";

describe("checkPassword", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://contoh.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    mocks.signIn.mockReset().mockResolvedValue({ error: null });
    mocks.signOut.mockReset().mockResolvedValue({ error: null });
    mocks.createClient.mockReset().mockReturnValue({ auth: { signInWithPassword: mocks.signIn, signOut: mocks.signOut } });
  });

  it("checks the password on a client that never touches the browser's session", async () => {
    expect(await checkPassword("ahmad@contoh.com", "lama12345")).toEqual({ error: null });
    expect(mocks.signIn).toHaveBeenCalledWith({ email: "ahmad@contoh.com", password: "lama12345" });
    const options = mocks.createClient.mock.calls[0][2];
    expect(options.auth).toMatchObject({ persistSession: false, autoRefreshToken: false });
  });

  it("revokes the session the check opened", async () => {
    await checkPassword("ahmad@contoh.com", "lama12345");
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("reports a wrong password without signing anything out", async () => {
    mocks.signIn.mockResolvedValue({ error: { message: "Invalid login credentials" } });
    expect(await checkPassword("ahmad@contoh.com", "salah123")).toEqual({ error: "Invalid login credentials" });
    expect(mocks.signOut).not.toHaveBeenCalled();
  });
});
