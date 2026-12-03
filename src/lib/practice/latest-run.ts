/**
 * Newest-wins for async work that can overlap: each run asks `isCurrent()` before applying its result,
 * so an older run that finishes late (a slow save from an earlier round) cannot overwrite a newer one.
 */
export function latestRun() {
  let newest = 0;
  return {
    start(): () => boolean {
      const run = ++newest;
      return () => run === newest;
    },
  };
}
