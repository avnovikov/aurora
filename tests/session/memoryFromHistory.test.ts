import { describe, expect, it } from "vitest";
import type { HistoryEntry } from "../../src/domain/program";
import { appendHistory, applySetLogToMemory, emptyMemory, loadMemories, saveMemories } from "../../src/session/history";
import { ensureMemoryFromHistory } from "../../src/session/memoryFromHistory";
import { appendSet, createEmptyLog } from "../../src/session/setLog";
import { useMemoryStorage } from "../helpers/storage";

useMemoryStorage();

const ID = "ntc_australian_chin_up";

function entry(completedAt: string, reps: number[], planned: number): Omit<HistoryEntry, "id"> {
  const sets = reps.map((completedReps, index) => ({
    exerciseId: ID, setIndex: index + 1, prescribedReps: planned, completedReps, loggedAt: completedAt, stopReason: "completed",
  }));
  return { completedAt, templateId: "t", templateName: "T", evaluation: "on_target", setCount: sets.length, exerciseIds: [ID], sets };
}

describe("last sessions from History (#459)", () => {
  it("notes the newest session once and leaves bests as stored", () => {
    saveMemories({ [ID]: { ...emptyMemory(ID), bestReps: 9 } });
    appendHistory(entry("2026-12-20T10:00:00Z", [10, 6], 7));
    appendHistory(entry("2026-09-15T10:00:00Z", [12, 12], 12));
    ensureMemoryFromHistory();
    const first = loadMemories()[ID]!;
    expect(first.last).toEqual({ reps: [10, 6], metPlan: false, at: "2026-12-20T10:00:00Z" });
    expect(first.bestReps).toBe(9);

    appendHistory(entry("2026-12-21T10:00:00Z", [1], 7));
    ensureMemoryFromHistory();
    expect(loadMemories()[ID]!.last).toEqual(first.last);
  });

  it("a session where no set could be finished holds the target", () => {
    const last = { reps: [10, 8, 9], metPlan: true, at: "2026-12-20T10:00:00Z" };
    const log = appendSet(createEmptyLog(), {
      slotId: "s", exerciseId: ID, setIndex: 1, prescribedReps: 10, completedReps: 0, addedLoadKg: 0, stopReason: "muscular_failure",
    });
    expect(applySetLogToMemory({ [ID]: { ...emptyMemory(ID), last } }, log)[ID]?.last).toEqual({ ...last, metPlan: false });
  });

  it("a light or deload day does not become the last session", () => {
    const log = appendSet(createEmptyLog(), {
      slotId: "s", exerciseId: ID, setIndex: 1, prescribedReps: 7, completedReps: 5, addedLoadKg: 0, stopReason: "completed",
    });
    expect(applySetLogToMemory({}, log, { lightDay: true })[ID]?.last).toBeUndefined();
    expect(applySetLogToMemory({}, log, { deload: true })[ID]?.last).toBeUndefined();
    expect(applySetLogToMemory({}, log)[ID]?.last).toMatchObject({ reps: [5], metPlan: false });
  });
});
