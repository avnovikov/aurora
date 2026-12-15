import { describe, expect, it } from "vitest";
import type { HistoryEntry } from "../../src/domain/program";
import type { Exercise, ExerciseMemory } from "../../src/domain/types";
import type { FamilyLadderIndex } from "../../src/progress/familyLadderIndex";
import { utcDayKey } from "../../src/progress/profileDayDelta";
import { collectProfileVotes } from "../../src/progress/profileVotes";
import { emptyMemory } from "../../src/progress/levelEvidence";

const NOW = new Date("2026-11-30T12:00:00Z");
const DAY = 86_400_000;

const standards = {
  novice: 1,
  beginner: 5,
  intermediate: 10,
  advanced: 15,
  elite: 25,
};

function ex(
  id: string,
  pattern: Exercise["pattern"],
  patch: Partial<Exercise> = {},
): Exercise {
  return {
    id,
    name: id,
    pattern,
    type: "dynamic",
    muscles: [],
    joints: [],
    standards,
    ...patch,
  };
}

function mem(id: string, bestReps: number, daysAgo: number): ExerciseMemory {
  return {
    ...emptyMemory(id),
    bestReps,
    lastSessionAt: new Date(NOW.getTime() - daysAgo * DAY).toISOString(),
  };
}

function ladder(members: { id: string; familyId: string; rank: number }[]): FamilyLadderIndex {
  const rows = members.map((m) => ({ ...m, name: m.id }));
  const byId = new Map(rows.map((m) => [m.id, m]));
  const byFamily = new Map<string, typeof rows>();
  for (const row of rows) {
    const list = byFamily.get(row.familyId) ?? [];
    list.push(row);
    byFamily.set(row.familyId, list);
  }
  return { byId, byFamily };
}

describe("collectProfileVotes (#333)", () => {
  it("keeps only the highest-rank family member", () => {
    const graph = {
      easy: ex("easy", "squat"),
      hard: ex("hard", "squat"),
    };
    const memories = {
      easy: mem("easy", 20, 0),
      hard: mem("hard", 12, 0),
    };
    const index = ladder([
      { id: "easy", familyId: "squat_single", rank: 1 },
      { id: "hard", familyId: "squat_single", rank: 3 },
    ]);
    const votes = collectProfileVotes({ graph, memories, index, now: NOW });
    expect(votes.map((v) => v.exerciseId)).toEqual(["hard"]);
  });

  it("does not double-count weighted and unweighted twins", () => {
    const graph = {
      step_up: ex("step_up", "squat", { weightedId: "wger_722" }),
      wger_722: ex("wger_722", "squat"),
    };
    const memories = {
      step_up: mem("step_up", 13, 0),
      wger_722: mem("wger_722", 30, 0),
    };
    const index = ladder([
      { id: "step_up", familyId: "squat_single", rank: 1 },
      { id: "wger_722", familyId: "squat_single", rank: 1 },
    ]);
    const votes = collectProfileVotes({ graph, memories, index, now: NOW });
    expect(votes.map((v) => v.exerciseId)).toEqual(["step_up"]);
  });

  it("lets the weighted twin stand in when the unweighted tip is absent", () => {
    const graph = {
      step_up: ex("step_up", "squat", { weightedId: "wger_722" }),
      wger_722: ex("wger_722", "squat"),
    };
    const memories = {
      wger_722: mem("wger_722", 30, 0),
    };
    const index = ladder([
      { id: "step_up", familyId: "squat_single", rank: 1 },
      { id: "wger_722", familyId: "squat_single", rank: 1 },
    ]);
    const votes = collectProfileVotes({ graph, memories, index, now: NOW });
    expect(votes.map((v) => v.exerciseId)).toEqual(["wger_722"]);
    expect(votes[0]?.tier).toBe("elite");
  });

  it("decays weight with Body session-age curve", () => {
    const graph = { move: ex("move", "squat") };
    const fresh = collectProfileVotes({
      graph,
      memories: { move: mem("move", 10, 0) },
      index: ladder([]),
      now: NOW,
    });
    const old = collectProfileVotes({
      graph,
      memories: { move: mem("move", 10, 49) },
      index: ladder([]),
      now: NOW,
    });
    expect(fresh[0]?.weight).toBe(1);
    expect(old[0]?.weight).toBeCloseTo(0.85, 2);
  });

  it("drops votes without lastSessionAt or near-zero weight", () => {
    const graph = {
      stale: ex("stale", "squat"),
      ancient: ex("ancient", "squat"),
    };
    const memories = {
      stale: { ...emptyMemory("stale"), bestReps: 10 },
      ancient: mem("ancient", 10, 700),
    };
    const votes = collectProfileVotes({
      graph,
      memories,
      index: ladder([]),
      now: NOW,
    });
    expect(votes).toEqual([]);
  });

  it("falls back to a fresher lower rung when the higher tip is stale", () => {
    const graph = {
      easy: ex("easy", "squat"),
      hard: ex("hard", "squat"),
    };
    const memories = {
      hard: { ...emptyMemory("hard"), bestReps: 20 },
      easy: mem("easy", 12, 0),
    };
    const index = ladder([
      { id: "easy", familyId: "squat_single", rank: 1 },
      { id: "hard", familyId: "squat_single", rank: 3 },
    ]);
    const votes = collectProfileVotes({ graph, memories, index, now: NOW });
    expect(votes.map((v) => v.exerciseId)).toEqual(["easy"]);
  });
});

describe("collectProfileVotes tip maturity (#395)", () => {
  const graph = {
    easy: ex("easy", "squat"),
    hard: ex("hard", "squat"),
  };
  const index = ladder([
    { id: "easy", familyId: "squat_single", rank: 1 },
    { id: "hard", familyId: "squat_single", rank: 3 },
  ]);

  function historyDays(
    exerciseId: string,
    dayKeys: readonly string[],
  ): HistoryEntry[] {
    return dayKeys.map((dayKey) => ({
      id: `${exerciseId}-${dayKey}`,
      completedAt: `${dayKey}T12:00:00.000Z`,
      templateId: "t",
      templateName: "t",
      evaluation: "completed" as const,
      setCount: 1,
      exerciseIds: [exerciseId],
      sets: [
        {
          exerciseId,
          setIndex: 0,
          prescribedReps: 5,
          completedReps: 5,
          loggedAt: `${dayKey}T12:00:00.000Z`,
          stopReason: "completed",
        },
      ],
    }));
  }

  function tipIds(
    memories: Record<string, ExerciseMemory>,
    history: HistoryEntry[],
  ): string[] {
    return collectProfileVotes({
      graph,
      memories,
      history,
      dayKeyOf: utcDayKey,
      index,
      now: NOW,
    }).map((v) => v.exerciseId);
  }

  it("keeps a mature lower tip when a newer higher rung has fewer than 3 days", () => {
    expect(
      tipIds(
        { easy: mem("easy", 15, 1), hard: mem("hard", 1, 0) },
        [
          ...historyDays("easy", ["2026-11-20", "2026-11-22", "2026-11-28"]),
          ...historyDays("hard", ["2026-11-30"]),
        ],
      ),
    ).toEqual(["easy"]);
  });

  it("promotes the higher tip once it has 3 distinct training days", () => {
    expect(
      tipIds(
        { easy: mem("easy", 15, 5), hard: mem("hard", 8, 0) },
        [
          ...historyDays("easy", ["2026-11-10", "2026-11-12", "2026-11-14"]),
          ...historyDays("hard", ["2026-11-20", "2026-11-25", "2026-11-30"]),
        ],
      ),
    ).toEqual(["hard"]);
  });

  it("falls back to the current tip when no family tip is mature yet", () => {
    expect(
      tipIds(
        { easy: mem("easy", 12, 1), hard: mem("hard", 1, 0) },
        [
          ...historyDays("easy", ["2026-11-28"]),
          ...historyDays("hard", ["2026-11-30"]),
        ],
      ),
    ).toEqual(["hard"]);
  });
});
