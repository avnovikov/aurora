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

  it("remembers the session before when it met its plan (#462)", () => {
    const logged = (reps: number, planned: number) => appendSet(createEmptyLog(), {
      slotId: "s", exerciseId: ID, setIndex: 1, prescribedReps: planned, completedReps: reps, addedLoadKg: 0, stopReason: "completed",
    });
    const first = applySetLogToMemory({}, logged(12, 12));
    const second = applySetLogToMemory(first, logged(11, 12));
    const third = applySetLogToMemory(second, logged(12, 12));
    expect(first[ID]?.last?.before).toBeUndefined();
    expect(second[ID]?.last?.before).toEqual([12]);
    expect(third[ID]?.last?.before).toBeUndefined();
  });

  it("reads the two newest sessions from History (#462)", () => {
    saveMemories({ [ID]: emptyMemory(ID) });
    appendHistory(entry("2026-12-18T10:00:00Z", [12, 12], 12));
    appendHistory(entry("2026-12-20T10:00:00Z", [12, 12], 12));
    ensureMemoryFromHistory();
    expect(loadMemories()[ID]?.last).toMatchObject({ reps: [12, 12], before: [12, 12] });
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
