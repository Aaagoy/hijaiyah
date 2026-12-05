import { describe, expect, it } from "vitest";
import { guestImportEntries, guestItemSave, guestProgressRows, parseGuestStars, recordGuestItem } from "./progress";

const A = "0b6f3a52-1d3e-4c55-9f0a-0a1b2c3d4e01";
const B = "0b6f3a52-1d3e-4c55-9f0a-0a1b2c3d4e02";
const C = "0b6f3a52-1d3e-4c55-9f0a-0a1b2c3d4e03";

describe("parseGuestStars", () => {
  it("starts empty when nothing is stored", () => {
    expect(parseGuestStars(null)).toEqual({});
  });

  it("reads the stored best stars per item", () => {
    expect(parseGuestStars(JSON.stringify({ [A]: 3, [B]: 1 }))).toEqual({ [A]: 3, [B]: 1 });
  });

  it("ignores anything that is not 1 to 3 whole stars", () => {
    expect(parseGuestStars(JSON.stringify({ [A]: 0, [B]: 4, [C]: 2.5, x: "3" }))).toEqual({});
  });

  it("treats broken or foreign data as empty", () => {
    expect(parseGuestStars("{not json")).toEqual({});
    expect(parseGuestStars("[3, 2]")).toEqual({});
    expect(parseGuestStars("7")).toEqual({});
  });
});

describe("recordGuestItem", () => {
  it("saves the stars of a first correct reading", () => {
    expect(recordGuestItem({}, A, 2)).toEqual({ [A]: 2 });
  });

  it("keeps the best stars of an item", () => {
    expect(recordGuestItem({ [A]: 3 }, A, 1)).toEqual({ [A]: 3 });
    expect(recordGuestItem({ [A]: 1 }, A, 3)).toEqual({ [A]: 3 });
  });

  it("does not change the stars it was given", () => {
    const before = { [A]: 1 } as const;
    recordGuestItem(before, A, 3);
    expect(before).toEqual({ [A]: 1 });
  });
});

describe("guestItemSave", () => {
  it("reports the XP of an improvement, like a save to an account", () => {
    const before = { [A]: 1 } as const;
    const after = recordGuestItem(before, A, 3);
    expect(guestItemSave(before, after, A, [A, B])).toEqual({
      ok: true,
      xpGained: 20,
      totalXp: 30,
      sublevelCompleted: false,
      sublevelStars: null,
    });
  });

  it("completes the sublevel once every item is read correctly, with the floor of the mean stars", () => {
    const before = { [A]: 3 } as const;
    const after = recordGuestItem(before, B, 2);
    expect(guestItemSave(before, after, B, [A, B])).toMatchObject({ sublevelCompleted: true, sublevelStars: 2 });
  });

  it("gives no XP for a worse replay", () => {
    const before = { [A]: 3 } as const;
    expect(guestItemSave(before, recordGuestItem(before, A, 1), A, [A])).toMatchObject({ xpGained: 0, totalXp: 30 });
  });
});

describe("guestProgressRows", () => {
  const items = [
    { id: A, sublevel_id: "S1" },
    { id: B, sublevel_id: "S1" },
    { id: C, sublevel_id: "S2" },
  ];

  it("lists the items read correctly", () => {
    expect(guestProgressRows({ [A]: 3 }, items).itemProgress).toEqual([{ item_id: A, best_stars: 3 }]);
  });

  it("marks a sublevel complete only when all its items are read correctly", () => {
    expect(guestProgressRows({ [A]: 3 }, items).sublevelProgress).toEqual([]);
    expect(guestProgressRows({ [A]: 3, [B]: 2 }, items).sublevelProgress).toEqual([{ sublevel_id: "S1", best_stars: 2 }]);
  });

  it("ignores stored items that are not on the page", () => {
    expect(guestProgressRows({ [C]: 3, other: 2 }, items.slice(0, 2))).toEqual({ itemProgress: [], sublevelProgress: [] });
  });
});

describe("guestImportEntries", () => {
  it("keeps item ids with 1 to 3 stars", () => {
    expect(guestImportEntries({ [A]: 3, [B]: 1 })).toEqual([
      [A, 3],
      [B, 1],
    ]);
  });

  it("drops entries that are not an item id with whole stars", () => {
    expect(guestImportEntries({ "not-an-id": 3, [A]: 5, [B]: "2", [C]: 2 })).toEqual([[C, 2]]);
  });

  it("accepts nothing from input that is not an object", () => {
    expect(guestImportEntries(null)).toEqual([]);
    expect(guestImportEntries([A])).toEqual([]);
    expect(guestImportEntries("x")).toEqual([]);
  });

  it("caps how many items one request may send", () => {
    const many = Object.fromEntries(
      Array.from({ length: 80 }, (_, i) => [`0b6f3a52-1d3e-4c55-9f0a-${String(i).padStart(12, "0")}`, 1]),
    );
    expect(guestImportEntries(many)).toHaveLength(50);
  });
});
