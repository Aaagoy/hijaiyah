import { describe, expect, it } from "vitest";
import { canSkip, initialExam, examReducer, remainingIds, type ExamState } from "./session-state";

const run = (state: ExamState, ...actions: Parameters<typeof examReducer>[1][]) => actions.reduce(examReducer, state);
const correct = { type: "verdict", status: "correct", heardKey: "t" } as const;
const wrong = { type: "verdict", status: "wrong", heardKey: "x" } as const;
const silent = { type: "verdict", status: "silent", heardKey: "__silence__" } as const;
const next = { type: "continue" } as const;

describe("examReducer", () => {
  it("gives 3 stars for a first-try correct reading", () => {
    const s = run(initialExam(["a", "b"]), correct);
    expect(s.itemStars).toEqual({ a: 3 });
    expect(s.phase).toBe("feedback");
  });

  it("gives 2 stars after two wrong readings", () => {
    const s = run(initialExam(["a"]), wrong, next, wrong, next, correct);
    expect(s.itemStars).toEqual({ a: 2 });
  });

  it("gives 1 star from the fifth attempt", () => {
    const s = run(initialExam(["a"]), wrong, next, wrong, next, wrong, next, wrong, next, correct);
    expect(s.itemStars).toEqual({ a: 1 });
  });

  it("does not count silence as an attempt", () => {
    const s = run(initialExam(["a"]), silent, next, silent, next, correct);
    expect(s.itemStars).toEqual({ a: 3 });
  });

  it("retries the same item after a wrong reading", () => {
    const s = run(initialExam(["a", "b"]), wrong, next);
    expect(s.index).toBe(0);
    expect(s.phase).toBe("answering");
    expect(s.attempts.a).toBe(1);
  });

  it("moves to the next item after a correct reading", () => {
    const s = run(initialExam(["a", "b"]), correct, next);
    expect(s.index).toBe(1);
    expect(s.phase).toBe("answering");
  });

  it("finishes after the last item is read correctly", () => {
    const s = run(initialExam(["a", "b"]), correct, next, wrong, next, correct, next);
    expect(s.finished).toBe(true);
    expect(s.itemStars).toEqual({ a: 3, b: 2 });
  });

  it("reports the attempt number for logging", () => {
    const s = run(initialExam(["a"]), wrong, next);
    expect(s.attempts.a + 1).toBe(2);
  });
});

const skip = { type: "skip" } as const;
const retry = { type: "retry" } as const;
/** Three wrong readings of the current item, back at the microphone. */
const threeMisses = [wrong, next, wrong, next, wrong, next] as const;

describe("skipping an item (lewati dulu)", () => {
  it("allows skipping only after 3 misses on the same item", () => {
    expect(canSkip(run(initialExam(["a", "b"]), wrong, next, wrong, next))).toBe(false);
    expect(canSkip(run(initialExam(["a", "b"]), ...threeMisses))).toBe(true);
  });

  it("counts a reading that was not heard as a miss, without costing a star", () => {
    const s = run(initialExam(["a"]), wrong, next, wrong, next, silent, next);
    expect(canSkip(s)).toBe(true);
    expect(run(s, correct).itemStars).toEqual({ a: 2 });
  });

  it("ignores a skip before the limit", () => {
    const s = run(initialExam(["a", "b"]), wrong, next, wrong, next);
    expect(examReducer(s, skip)).toBe(s);
  });

  it("never skips an item that was just read correctly", () => {
    const s = run(initialExam(["a", "b"]), ...threeMisses, correct);
    expect(canSkip(s)).toBe(false);
    expect(examReducer(s, skip)).toBe(s);
  });

  it("can skip from the result of a wrong reading, without a star for that item", () => {
    const s = run(initialExam(["a", "b"]), wrong, next, wrong, next, wrong, skip);
    expect(s).toMatchObject({ index: 1, phase: "answering", last: null, itemStars: {} });
  });

  it("ends the round with a summary, not the finish, when a skipped item is left", () => {
    const s = run(initialExam(["a", "b"]), ...threeMisses, skip, correct, next);
    expect(s.phase).toBe("summary");
    expect(s.finished).toBe(false);
    expect(remainingIds(s)).toEqual(["a"]);
  });

  it("opens the summary when the last item left is skipped", () => {
    const s = run(initialExam(["a"]), ...threeMisses, skip);
    expect(s.phase).toBe("summary");
    expect(remainingIds(s)).toEqual(["a"]);
  });

  it("starts a new round with only the items left, keeping the misses and attempts", () => {
    const s = run(initialExam(["a", "b"]), ...threeMisses, skip, correct, next, retry);
    expect(s).toMatchObject({ order: ["a"], index: 0, phase: "answering" });
    expect(canSkip(s)).toBe(true);
    const done = run(s, correct, next);
    expect(done.finished).toBe(true);
    // a: 3 wrong readings plus the correct one in the second round = 4 attempts = 2 stars.
    expect(done.itemStars).toEqual({ a: 2, b: 3 });
  });

  it("shows the summary again when an item is skipped once more", () => {
    const s = run(initialExam(["a", "b"]), ...threeMisses, skip, correct, next, retry, skip);
    expect(s.phase).toBe("summary");
    expect(remainingIds(s)).toEqual(["a"]);
  });

  it("ignores retry outside the summary, and readings or continue inside it", () => {
    const answering = initialExam(["a"]);
    expect(examReducer(answering, retry)).toBe(answering);
    const summary = run(initialExam(["a"]), ...threeMisses, skip);
    expect(examReducer(summary, correct)).toBe(summary);
    expect(examReducer(summary, next)).toBe(summary);
  });
});
