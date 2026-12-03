import { describe, expect, it } from "vitest";
import { latestRun } from "./latest-run";

describe("latestRun", () => {
  it("lets only the newest run apply its result, even when an older one finishes last", async () => {
    const runs = latestRun();
    const applied: string[] = [];
    let finishFirst!: () => void;
    const first = (async () => {
      const isCurrent = runs.start();
      await new Promise<void>((resolve) => (finishFirst = resolve));
      if (isCurrent()) applied.push("round 1");
    })();
    const second = (async () => {
      const isCurrent = runs.start();
      await Promise.resolve();
      if (isCurrent()) applied.push("round 2");
    })();
    await second;
    finishFirst();
    await first;
    expect(applied).toEqual(["round 2"]);
  });

  it("applies a run that is still the newest when it finishes", async () => {
    const runs = latestRun();
    const isCurrent = runs.start();
    await Promise.resolve();
    expect(isCurrent()).toBe(true);
  });
});
