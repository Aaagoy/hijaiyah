import { beforeEach, describe, expect, it, vi } from "vitest";

// Supabase and Next's redirect are the boundaries; which columns are read and the fallback are real.
const mocks = vi.hoisted(() => ({ single: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: "u1" } } }) },
    from: (table: string) => ({
      select: (columns: string) => ({
        eq: (column: string, value: string) => ({ single: () => mocks.single({ table, columns, column, value }) }),
      }),
    }),
  }),
}));

import { requireProfile } from "./queries";

const FULL_ROW = {
  id: "u1",
  username: "Ahmad_23",
  display_name: "Ahmad 😎",
  xp: 40,
  avatar: "huruf:ba",
  photo: "u1/1.webp",
  is_tester: false,
  username_changed_at: null,
  display_name_changed_at: "2026-12-02T07:30:00+00:00",
  photo_uploaded_at: "2026-11-30T01:00:00+00:00",
};
const MISSING_COLUMN = { data: null, error: { message: "column profiles.display_name does not exist" } };

describe("requireProfile", () => {
  beforeEach(() => {
    mocks.single.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("reads the signed-in user's profile with both names, the saved photo and the change times", async () => {
    mocks.single.mockResolvedValue({ data: FULL_ROW, error: null });
    expect(await requireProfile()).toEqual(FULL_ROW);
    const query = mocks.single.mock.calls[0][0];
    expect(query).toMatchObject({ table: "profiles", column: "id", value: "u1" });
    for (const column of Object.keys(FULL_ROW)) expect(query.columns, column).toContain(column);
  });

  it("keeps working before migration 0009, with the username as the display name", async () => {
    mocks.single
      .mockResolvedValueOnce(MISSING_COLUMN)
      .mockResolvedValueOnce({ data: { id: "u1", username: "ahmad_23", xp: 40, avatar: "foto:u1/1.webp" }, error: null });
    expect(await requireProfile()).toEqual({
      id: "u1",
      username: "ahmad_23",
      display_name: "ahmad_23",
      xp: 40,
      avatar: "foto:u1/1.webp",
      photo: "u1/1.webp",
      is_tester: false,
      username_changed_at: null,
      display_name_changed_at: null,
      photo_uploaded_at: null,
    });
  });

  it("sends the user to the login page when even the basic profile cannot be read", async () => {
    mocks.single.mockResolvedValue(MISSING_COLUMN);
    await expect(requireProfile()).rejects.toThrow("REDIRECT:/masuk");
  });

  it("does not use the fallback for other errors", async () => {
    mocks.single.mockResolvedValue({ data: null, error: { message: "JWT expired" } });
    await expect(requireProfile()).rejects.toThrow("REDIRECT:/masuk");
    expect(mocks.single).toHaveBeenCalledTimes(1);
  });
});
