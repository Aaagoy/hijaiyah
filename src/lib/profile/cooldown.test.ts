import { describe, expect, it } from "vitest";
import { formatWib, nextChangeAt, untilFromDetail } from "./cooldown";

const NOW = new Date("2026-12-02T07:30:00Z");

describe("nextChangeAt", () => {
  it("allows a change when nothing was changed yet", () => {
    expect(nextChangeAt(null, false, NOW)).toBeNull();
  });

  it("waits until 7 days after the last change", () => {
    // Changed 6 days ago.
    expect(nextChangeAt("2026-11-26T07:30:00+00:00", false, NOW)).toEqual(new Date("2026-12-03T07:30:00Z"));
  });

  it("allows a change once 7 days have passed, like the database", () => {
    expect(nextChangeAt("2026-11-25T07:29:00+00:00", false, NOW)).toBeNull(); // 7 days and 1 minute ago
    expect(nextChangeAt("2026-11-25T07:30:00+00:00", false, NOW)).toBeNull(); // exactly 7 days ago
  });

  it("never limits test accounts", () => {
    expect(nextChangeAt("2026-12-02T07:00:00+00:00", true, NOW)).toBeNull();
  });

  it("leaves the decision to the database when the time cannot be read", () => {
    expect(nextChangeAt("bukan waktu", false, NOW)).toBeNull();
  });
});

describe("formatWib", () => {
  it("writes the day, date and time in Western Indonesian Time", () => {
    expect(formatWib(new Date("2026-12-09T07:30:00Z"))).toBe("Rabu, 9 Desember 2026 pukul 14.30 WIB");
  });

  it("uses the Jakarta date, which is a day ahead late in the UTC evening", () => {
    expect(formatWib(new Date("2026-12-09T18:05:00Z"))).toBe("Kamis, 10 Desember 2026 pukul 01.05 WIB");
  });
});

describe("untilFromDetail", () => {
  it("reads the moment the database puts in a refusal", () => {
    expect(untilFromDetail("2026-12-09T07:30:00.123456+00:00")).toEqual(new Date("2026-12-09T07:30:00.123Z"));
  });

  it("returns null when the detail is missing or unreadable", () => {
    expect(untilFromDetail(undefined)).toBeNull();
    expect(untilFromDetail(null)).toBeNull();
    expect(untilFromDetail("x")).toBeNull();
  });
});
