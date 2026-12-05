import { describe, expect, it } from "vitest";
import { guestHomeLevels, type TrialContent } from "./home";

const content: TrialContent = {
  levels: [
    { id: "L1", key: "huruf", ord: 1, title: "Huruf Hijaiyah", description: "d", coming_soon: false },
    { id: "L2", key: "fathah", ord: 2, title: "Fathah", description: "d", coming_soon: false },
  ],
  sublevels: [
    { id: "S2", level_id: "L1", key: "huruf-2", ord: 2, title: "ح خ" },
    { id: "S1", level_id: "L1", key: "huruf-1", ord: 1, title: "ا ب" },
  ],
  items: [
    { id: "a", sublevel_id: "S1" },
    { id: "b", sublevel_id: "S1" },
    { id: "c", sublevel_id: "S2" },
  ],
};

describe("guestHomeLevels", () => {
  it("shows only the levels that have trial sublevels", () => {
    expect(guestHomeLevels(content, {}).map((l) => l.key)).toEqual(["huruf"]);
  });

  it("opens the first trial sublevel and keeps the second closed until the first is done, like an account", () => {
    const [level] = guestHomeLevels(content, { a: 3 });
    expect(level.sublevels.map((s) => [s.key, s.locked, s.itemsDone])).toEqual([
      ["huruf-1", false, 1],
      ["huruf-2", true, 0],
    ]);
  });

  it("opens the second trial sublevel once the guest completes the first", () => {
    const [level] = guestHomeLevels(content, { a: 3, b: 1 });
    expect(level.sublevels.map((s) => [s.key, s.locked, s.completed, s.stars])).toEqual([
      ["huruf-1", false, true, 2],
      ["huruf-2", false, false, 0],
    ]);
  });
});
