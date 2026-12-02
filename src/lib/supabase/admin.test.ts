import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The Supabase client is the external boundary; the lookup logic is real.
const mocks = vi.hoisted(() => ({ createClient: vi.fn(), rpc: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@supabase/supabase-js", () => ({ createClient: mocks.createClient }));

import { emailForUsername } from "./admin";

describe("emailForUsername", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://contoh.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "kunci-uji");
    mocks.rpc.mockReset();
    mocks.createClient.mockReset().mockReturnValue({ rpc: mocks.rpc });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns the email that belongs to the username", async () => {
    mocks.rpc.mockResolvedValue({ data: "ahmad@contoh.com", error: null });
    expect(await emailForUsername("Ahmad Yusuf")).toEqual({ kind: "found", email: "ahmad@contoh.com" });
    expect(mocks.rpc).toHaveBeenCalledWith("login_email", { p_username: "Ahmad Yusuf" });
  });

  it("looks it up with the service role key, without keeping a session", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    await emailForUsername("Ahmad Yusuf");
    expect(mocks.createClient).toHaveBeenCalledWith(
      "https://contoh.supabase.co",
      "kunci-uji",
      expect.objectContaining({ auth: expect.objectContaining({ persistSession: false, autoRefreshToken: false }) }),
    );
  });

  it("reports a username nobody has as none", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    expect(await emailForUsername("Tidak Ada")).toEqual({ kind: "none" });
  });

  it("reports the lookup as unavailable when the database refuses it", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: "function public.login_email(text) does not exist" } });
    expect(await emailForUsername("Ahmad Yusuf")).toEqual({ kind: "unavailable" });
  });

  it("reports the lookup as unavailable when the request itself fails", async () => {
    mocks.rpc.mockRejectedValue(new Error("fetch failed"));
    expect(await emailForUsername("Ahmad Yusuf")).toEqual({ kind: "unavailable" });
  });

  it("reports the lookup as unavailable without a service role key, and never calls Supabase", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    expect(await emailForUsername("Ahmad Yusuf")).toEqual({ kind: "unavailable" });
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("never writes the key to the server log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.rpc.mockResolvedValue({ data: null, error: { message: "permission denied" } });
    await emailForUsername("Ahmad Yusuf");
    expect(log).toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).not.toContain("kunci-uji");
  });
});
