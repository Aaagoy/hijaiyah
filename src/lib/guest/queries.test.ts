import { beforeEach, describe, expect, it, vi } from "vitest";

// Supabase is the boundary: each table's answer is simulated.
const mocks = vi.hoisted(() => ({ tables: {} as Record<string, { data: unknown; error: { message: string } | null }> }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (table: string) => {
      const answer = Promise.resolve(mocks.tables[table]);
      const query = { eq: () => query, in: () => query, then: answer.then.bind(answer) };
      return { select: () => query };
    },
  }),
}));

import { loadTrial } from "./queries";

const LEVEL = { id: "L1", key: "huruf", ord: 1, title: "Huruf", description: "d", coming_soon: false };
const SUB = { id: "S1", level_id: "L1", key: "huruf-1", ord: 1, title: "ا ب" };

describe("loadTrial", () => {
  beforeEach(() => {
    mocks.tables = {
      levels: { data: [LEVEL], error: null },
      sublevels: { data: [SUB], error: null },
      items: { data: [{ id: "a", sublevel_id: "S1" }], error: null },
    };
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("returns the levels, the trial sublevels and their items", async () => {
    expect(await loadTrial()).toEqual({
      kind: "ready",
      content: { levels: [LEVEL], sublevels: [SUB], items: [{ id: "a", sublevel_id: "S1" }] },
    });
  });

  it("is unavailable before migration 0010 is run", async () => {
    mocks.tables.sublevels = { data: null, error: { message: "column sublevels.trial does not exist" } };
    expect(await loadTrial()).toEqual({ kind: "unavailable" });
  });

  it("is unavailable when no sublevel is open for the trial (content not seeded)", async () => {
    mocks.tables.sublevels = { data: [], error: null };
    expect(await loadTrial()).toEqual({ kind: "unavailable" });
  });
});
