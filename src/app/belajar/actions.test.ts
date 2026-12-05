import { beforeEach, describe, expect, it, vi } from "vitest";

// Supabase is the boundary: which items count as trial and what record_item answers are simulated.
const mocks = vi.hoisted(() => ({ trialItems: vi.fn(), rpc: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => ({ select: () => ({ in: (_column: string, ids: string[]) => ({ eq: () => mocks.trialItems(ids) }) }) }),
    rpc: (fn: string, args: unknown) => ({ single: () => mocks.rpc(fn, args) }),
  }),
}));

import { importGuestProgress } from "./actions";

const A = "0b6f3a52-1d3e-4c55-9f0a-0a1b2c3d4e01";
const B = "0b6f3a52-1d3e-4c55-9f0a-0a1b2c3d4e02";
const C = "0b6f3a52-1d3e-4c55-9f0a-0a1b2c3d4e03";
const saved = (xp: number) => ({
  data: { xp_gained: xp, total_xp: 100, sublevel_completed: false, sublevel_stars: null },
  error: null,
});

describe("importGuestProgress", () => {
  beforeEach(() => {
    mocks.trialItems.mockReset().mockImplementation(async (ids: string[]) => ({
      data: ids.filter((id) => id !== C).map((id) => ({ id })),
      error: null,
    }));
    mocks.rpc.mockReset().mockResolvedValue(saved(30));
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("saves each trial item to the account through record_item, like an exam", async () => {
    expect(await importGuestProgress({ [A]: 3, [B]: 2 })).toEqual({ ok: true, imported: 2, xpGained: 60 });
    expect(mocks.rpc).toHaveBeenCalledWith("record_item", { p_item_id: A, p_stars: 3 });
    expect(mocks.rpc).toHaveBeenCalledWith("record_item", { p_item_id: B, p_stars: 2 });
  });

  it("leaves out items that are not part of the trial", async () => {
    expect(await importGuestProgress({ [A]: 3, [C]: 1 })).toEqual({ ok: true, imported: 1, xpGained: 30 });
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
  });

  it("does not contact Supabase when there is nothing valid to save", async () => {
    expect(await importGuestProgress({ "not-an-id": 3 })).toEqual({ ok: true, imported: 0, xpGained: 0 });
    expect(mocks.trialItems).not.toHaveBeenCalled();
  });

  it("reports a failed save, so the browser keeps the progress and tries again later", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: "network" } });
    expect(await importGuestProgress({ [A]: 3 })).toEqual({ ok: false });
  });

  it("reports a failure when the trial items cannot be looked up (migration 0010 not run)", async () => {
    mocks.trialItems.mockResolvedValue({ data: null, error: { message: 'column sublevels.trial does not exist' } });
    expect(await importGuestProgress({ [A]: 3 })).toEqual({ ok: false });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
