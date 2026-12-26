import { describe, expect, it } from "vitest";
import type { HistoryEntry } from "../../src/domain/program";
import type { Exercise } from "../../src/domain/types";
import {
  buildExerciseLoggedSessions,
  EXERCISE_LOGGED_SESSIONS_LIMIT,
} from "../../src/progress/exerciseLoggedSessions";
import { sessionMeta } from "../../src/progress/exerciseLoggedSessionsPresent";

const graph: Record<string, Exercise> = {
  pushup: {
    id: "pushup",
    name: "Push-up",
    pattern: "horizontal_push",
    type: "dynamic",
    muscles: [],
    joints: [],
    role: "work",
    regions: ["push"],
    cues: [],
  },
};

function historySession(
  id: string,
  completedAt: string,
  sets: {
    setIndex: number;
    completedReps: number;
    prescribedReps?: number;
    stopReason?: "completed" | "skipped";
    loggedAt?: string;
  }[],
): HistoryEntry {
  return {
    id,
    completedAt,
    templateId: "tmpl",
    templateName: "Upper",
    evaluation: "on_target",
    setCount: sets.length,
    exerciseIds: ["pushup"],
    sets: sets.map((set) => ({
      exerciseId: "pushup",
      setIndex: set.setIndex,
      prescribedReps: set.prescribedReps ?? 8,
      completedReps: set.completedReps,
      stopReason: set.stopReason ?? "completed",
      loggedAt: set.loggedAt ?? completedAt,
    })),
  };
}

describe("buildExerciseLoggedSessions", () => {
  it("rolls sets into History-style reps and keeps the newest five", () => {
    const history = Array.from({ length: 7 }, (_, index) => {
      const day = String(10 + index).padStart(2, "0");
      return historySession(`s${index}`, `2026-12-${day}T10:00:00.000Z`, [
        { setIndex: 1, completedReps: 8 },
        { setIndex: 2, completedReps: 7 },
        { setIndex: 3, completedReps: 6 },
      ]);
    });
    const model = buildExerciseLoggedSessions({
      history,
      graph,
      exerciseId: "pushup",
    });
    expect(model.sessions).toHaveLength(EXERCISE_LOGGED_SESSIONS_LIMIT);
    const newest = model.sessions[0];
    expect(newest).toBeDefined();
    expect(newest?.sessionId).toBe("s6");
    expect(newest?.completedRepsBySet).toEqual([8, 7, 6]);
    expect(sessionMeta(newest!)).toBe("8 / 7 / 6");
    expect(model.sessions.at(-1)?.sessionId).toBe("s2");
  });

  it("omits sessions whose recorded sets for the move are all skipped or 0", () => {
    const skipped = historySession("skip", "2026-12-12T10:00:00.000Z", [
      { setIndex: 1, completedReps: 0, stopReason: "skipped" },
    ]);
    const model = buildExerciseLoggedSessions({
      history: [skipped, historySession("real", "2026-12-11T10:00:00.000Z", [{ setIndex: 1, completedReps: 8 }])],
      graph,
      exerciseId: "pushup",
    });
    expect(model.sessions.map((session) => session.sessionId)).toEqual(["real"]);
    expect(model.sessions[0]?.completedRepsBySet).toEqual([8]);
  });

  it("keeps completed sets on a mixed session without inventing skipped reps", () => {
    const mixed = historySession("mixed", "2026-12-12T10:00:00.000Z", [
      { setIndex: 1, completedReps: 8, loggedAt: "2026-12-12T09:50:00.000Z" },
      { setIndex: 2, completedReps: 0, stopReason: "skipped", loggedAt: "2026-12-12T09:52:00.000Z" },
    ]);
    const model = buildExerciseLoggedSessions({
      history: [mixed],
      graph,
      exerciseId: "pushup",
    });
    expect(model.sessions).toHaveLength(1);
    expect(model.sessions[0]?.completedRepsBySet).toEqual([8]);
  });

  it("keeps legacy summaries without inventing reps", () => {
    const legacy: HistoryEntry = {
      id: "legacy",
      completedAt: "2026-11-01T09:00:00.000Z",
      templateId: "tmpl",
      templateName: "Upper",
      evaluation: "on_target",
      setCount: 12,
      exerciseIds: ["pushup"],
    };
    const model = buildExerciseLoggedSessions({
      history: [legacy],
      graph,
      exerciseId: "pushup",
    });
    expect(model.hasLegacy).toBe(true);
    const [only] = model.sessions;
    expect(only?.legacy).toBe(true);
    expect(sessionMeta(only!)).toBe("12 sets that session (summary)");
  });
});
