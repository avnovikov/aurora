import { describe, expect, it } from "vitest";
import { applySetLogToMemory } from "../../src/session/history";
import { appendSet, createEmptyLog, markSkipped, type WorkoutLog } from "../../src/session/setLog";

function oneFullSet(): WorkoutLog {
  return appendSet(createEmptyLog(), {
    slotId: "a",
    exerciseId: "hf_2",
    setIndex: 1,
    prescribedReps: 8,
    completedReps: 8,
    addedLoadKg: 0,
    stopReason: "completed",
  });
}

describe("progression after a skipped set", () => {
  it("counts a fully logged exercise as at standard", () => {
    expect(applySetLogToMemory({}, oneFullSet()).hf_2?.sessionsAtStandard).toBe(1);
  });

  it("does not count it when a later set was skipped", () => {
    const log = markSkipped(oneFullSet(), "hf_2");
    expect(applySetLogToMemory({}, log).hf_2?.sessionsAtStandard).toBe(0);
  });
});
