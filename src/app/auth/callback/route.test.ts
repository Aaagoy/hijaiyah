import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Supabase is the external boundary here: only the code exchange is replaced.
const exchange = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { exchangeCodeForSession: exchange } }),
}));

import { GET } from "./route";

const ORIGIN = "http://localhost:3000";
const visit = async (query: string) =>
  (await GET(new NextRequest(`${ORIGIN}/auth/callback${query}`))).headers.get("location");

describe("GET /auth/callback", () => {
  beforeEach(() => {
    exchange.mockReset().mockResolvedValue({ error: null });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("opens the lessons once the code is exchanged", async () => {
    expect(await visit("?code=abc")).toBe(`${ORIGIN}/belajar`);
    expect(exchange).toHaveBeenCalledWith("abc");
  });

  it("ignores a requested destination", async () => {
    expect(await visit("?code=abc&next=https://contoh.com")).toBe(`${ORIGIN}/belajar`);
  });

  it("returns to login with a cancelled notice when Google access is declined", async () => {
    expect(await visit("?error=access_denied")).toBe(`${ORIGIN}/masuk?google=batal`);
    expect(exchange).not.toHaveBeenCalled();
  });

  it("returns to login with a failed notice when the account could not be created", async () => {
    expect(await visit("?error=server_error&error_description=Database+error")).toBe(`${ORIGIN}/masuk?google=gagal`);
  });

  it("returns to login with a failed notice when the code is missing", async () => {
    expect(await visit("")).toBe(`${ORIGIN}/masuk?google=gagal`);
    expect(exchange).not.toHaveBeenCalled();
  });

  it("returns to login with a failed notice when the code is rejected", async () => {
    exchange.mockResolvedValue({ error: { message: "expired" } });
    expect(await visit("?code=lama")).toBe(`${ORIGIN}/masuk?google=gagal`);
  });
});
