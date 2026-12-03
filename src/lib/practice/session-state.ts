import { starsForAttempts, type Stars } from "@/lib/game/progression";
import type { VerdictStatus } from "@/lib/recognition/scoring";

/** After this many misses on one item (wrong or not heard), the child may skip it for now. */
export const SKIP_AFTER_MISSES = 3;

export interface ExamState {
  /** The items of the current round. A new round ("Coba lagi") holds only the items left. */
  order: string[];
  index: number;
  /** Counted attempts per item, for stars (silence is not counted). Carries over between rounds. */
  attempts: Record<string, number>;
  /** Wrong readings and readings not heard, per item, for the skip button. Carries over between rounds. */
  misses: Record<string, number>;
  itemStars: Record<string, Stars>;
  /** "summary": the round is over but some items are not read correctly yet. */
  phase: "answering" | "feedback" | "summary";
  last: { status: VerdictStatus; heardKey: string | null } | null;
  /** Only true once every item of the exam is read correctly. */
  finished: boolean;
}

export type ExamAction =
  | { type: "verdict"; status: VerdictStatus; heardKey: string | null }
  | { type: "continue" }
  | { type: "skip" }
  | { type: "retry" };

export function initialExam(itemIds: string[]): ExamState {
  return {
    order: itemIds,
    index: 0,
    attempts: {},
    misses: {},
    itemStars: {},
    phase: "answering",
    last: null,
    finished: false,
  };
}

/** The items of this round that are not read correctly yet, in round order. */
export function remainingIds(state: ExamState): string[] {
  return state.order.filter((id) => state.itemStars[id] === undefined);
}

/** Whether the current item may be skipped: not read correctly yet, and missed often enough. */
export function canSkip(state: ExamState): boolean {
  const id = state.order[state.index];
  if (state.finished || id === undefined || state.itemStars[id] !== undefined) return false;
  if (state.phase === "summary" || (state.phase === "feedback" && state.last?.status === "correct")) return false;
  return (state.misses[id] ?? 0) >= SKIP_AFTER_MISSES;
}

/** Move past the current item; after the last one, finish or show what is left. */
function advance(state: ExamState): ExamState {
  const index = state.index + 1;
  const moved = { ...state, index, phase: "answering" as const, last: null };
  if (index < state.order.length) return moved;
  return remainingIds(moved).length === 0 ? { ...moved, finished: true } : { ...moved, phase: "summary" };
}

export function examReducer(state: ExamState, action: ExamAction): ExamState {
  if (state.finished) return state;

  if (action.type === "retry") {
    if (state.phase !== "summary") return state;
    return { ...state, order: remainingIds(state), index: 0, phase: "answering", last: null };
  }

  const id = state.order[state.index];
  if (id === undefined || state.phase === "summary") return state;

  if (action.type === "skip") return canSkip(state) ? advance(state) : state;

  if (action.type === "verdict") {
    if (state.phase !== "answering") return state;
    const last = { status: action.status, heardKey: action.heardKey };
    const misses = action.status === "correct" ? state.misses : { ...state.misses, [id]: (state.misses[id] ?? 0) + 1 };
    if (action.status === "silent") return { ...state, misses, phase: "feedback", last };
    const attempts = (state.attempts[id] ?? 0) + 1;
    const itemStars = action.status === "correct" ? { ...state.itemStars, [id]: starsForAttempts(attempts) } : state.itemStars;
    return { ...state, attempts: { ...state.attempts, [id]: attempts }, misses, itemStars, phase: "feedback", last };
  }

  if (state.phase !== "feedback") return state;
  if (state.last?.status !== "correct") return { ...state, phase: "answering", last: null };
  return advance(state);
}
