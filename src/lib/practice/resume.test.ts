import { describe, expect, it } from "vitest";
import { examItemIds, failedItemIds, sublevelDoneBefore, summarizeSaves, type ItemSave } from "./resume";

describe("sublevelDoneBefore", () => {
  it("is true when the page loaded with the sublevel completed", () => {
    expect(sublevelDoneBefore(true, ["a", "b"], new Set())).toBe(true);
  });
  it("is true when every item was saved while the page was open", () => {
    expect(sublevelDoneBefore(false, ["a", "b"], new Set(["a", "b"]))).toBe(true);
  });
  it("is false while an item is still missing", () => {
    expect(sublevelDoneBefore(false, ["a", "b"], new Set(["a"]))).toBe(false);
  });
});

describe("examItemIds", () => {
  const items = ["a", "b", "c", "d", "e"];
  it("continues an unfinished exam with the items not read correctly yet", () => {
    expect(examItemIds(items, new Set(["a", "c"]), false)).toEqual(["b", "d", "e"]);
  });
  it("starts with every item when nothing is done", () => {
    expect(examItemIds(items, new Set(), false)).toEqual(items);
  });
  it("replays every item of a completed sublevel", () => {
    expect(examItemIds(items, new Set(items), true)).toEqual(items);
  });
  it("replays every item when all are done but the sublevel is not marked complete", () => {
    expect(examItemIds(items, new Set(items), false)).toEqual(items);
  });
});

describe("summarizeSaves", () => {
  it("adds up XP and takes the sublevel result from the save that completed it", () => {
    expect(
      summarizeSaves([
        { ok: true, xpGained: 30, totalXp: 30, sublevelCompleted: false, sublevelStars: null },
        { ok: true, xpGained: 20, totalXp: 50, sublevelCompleted: true, sublevelStars: 2 },
      ]),
    ).toEqual({ ok: true, xpGained: 50, totalXp: 50, sublevelCompleted: true, sublevelStars: 2 });
  });
  it("counts every item's XP once when only the failed saves are sent again", () => {
    // a was saved (+30); b and c failed and are sent again. Sending a again would return it with 0 XP.
    const firstTry: [string, ItemSave][] = [
      ["a", { ok: true, xpGained: 30, totalXp: 30, sublevelCompleted: false, sublevelStars: null }],
      ["b", { ok: false }],
      ["c", { ok: false }],
    ];
    expect(failedItemIds(firstTry)).toEqual(["b", "c"]);
    const afterResend = new Map(firstTry);
    afterResend.set("b", { ok: true, xpGained: 20, totalXp: 50, sublevelCompleted: false, sublevelStars: null });
    afterResend.set("c", { ok: true, xpGained: 10, totalXp: 60, sublevelCompleted: true, sublevelStars: 2 });
    expect(summarizeSaves([...afterResend.values()])).toEqual({
      ok: true,
      xpGained: 60,
      totalXp: 60,
      sublevelCompleted: true,
      sublevelStars: 2,
    });
  });
  it("finds nothing to send again when every save worked", () => {
    expect(failedItemIds([["a", { ok: true, xpGained: 30, totalXp: 30, sublevelCompleted: false, sublevelStars: null }]])).toEqual([]);
  });
  it("fails when any save failed", () => {
    expect(summarizeSaves([{ ok: true, xpGained: 30, totalXp: 30, sublevelCompleted: false, sublevelStars: null }, { ok: false }]).ok).toBe(false);
  });
});
