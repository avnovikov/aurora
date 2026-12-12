import { describe, expect, it } from "vitest";
import type { HistoryEntry, HistorySetRecord } from "../../src/domain/program";
import type { Exercise, ExerciseMemory } from "../../src/domain/types";
import { buildLevelProfile } from "../../src/progress/levelProfile";
import {
  endOfUtcDay,
  memoriesAsOfDay,
  previousTrainingDayKey,
  profileDayDeltas,
  utcDayKey,
  withProfileDayDeltas,
} from "../../src/progress/profileDayDelta";
import { emptyMemory } from "../../src/session/history";
import { formatProfilePercent } from "../../src/ui/progressView";

const NOW = new Date("2026-12-12T12:00:00Z");
const DAY_PRIOR = "2026-12-10";
const DAY_GAP = "2026-12-11";

const standards = {
  novice: 1,
  beginner: 3,
  intermediate: 8,
  advanced: 12,
  elite: 20,
};

const emptyIndex = { byId: new Map(), byFamily: new Map() };

function exercise(id: string, pattern: Exercise["pattern"]): Exercise {
  return {
    id,
    name: id,
    pattern,
    type: "dynamic",
    muscles: [],
    joints: [],
    standards,
  };
}

function trained(id: string, bestReps: number, lastSessionAt: string): ExerciseMemory {
  return {
    ...emptyMemory(id),
    bestReps,
    lastSessionAt,
    sessionsAtStandard: 1,
  };
}

function set(
  exerciseId: string,
  completedReps: number,
  loggedAt: string,
): HistorySetRecord {
  return {
    exerciseId,
    setIndex: 0,
    prescribedReps: completedReps,
    completedReps,
    loggedAt,
    stopReason: "completed",
  };
}

function session(
  id: string,
  completedAt: string,
  sets: HistorySetRecord[],
): HistoryEntry {
  return {
    id,
    completedAt,
    templateId: "t",
    templateName: "T",
    evaluation: "ok",
    setCount: sets.length,
    exerciseIds: [...new Set(sets.map((s) => s.exerciseId))],
    sets,
  };
}

/** Two-day squat history: prior day then today, same or different bests. */
function squatDayPair(priorReps: number, todayReps: number) {
  const graph = { squat: exercise("squat", "squat") };
  const history = [
    session("today", "2026-12-12T10:00:00Z", [
      set("squat", todayReps, "2026-12-12T10:00:00Z"),
    ]),
    session("prior", `${DAY_PRIOR}T10:00:00Z`, [
      set("squat", priorReps, `${DAY_PRIOR}T10:00:00Z`),
    ]),
  ];
  const memories = {
    squat: trained("squat", todayReps, "2026-12-12T10:00:00Z"),
  };
  const currentRows = buildLevelProfile({
    graph,
    memories,
    now: NOW,
    index: emptyIndex,
  }).rows;
  const dayOpts = { dayKeyOf: utcDayKey, endOfDay: endOfUtcDay };
  return { graph, history, memories, currentRows, dayOpts };
}

describe("previousTrainingDayKey", () => {
  it("skips empty calendar days and returns the prior training day", () => {
    const history = [
      session("today", "2026-12-12T10:00:00Z", [
        set("squat", 10, "2026-12-12T10:00:00Z"),
      ]),
      session("gap", `${DAY_GAP}T10:00:00Z`, [
        set("pull", 5, `${DAY_GAP}T10:00:00Z`),
      ]),
      session("prior", `${DAY_PRIOR}T10:00:00Z`, [
        set("squat", 8, `${DAY_PRIOR}T10:00:00Z`),
      ]),
    ];
    expect(
      previousTrainingDayKey({
        history,
        exerciseIds: ["squat"],
        beforeDayKey: utcDayKey(NOW),
        dayKeyOf: utcDayKey,
      }),
    ).toBe(DAY_PRIOR);
  });

  it("returns undefined when no earlier training day exists", () => {
    const history = [
      session("only", "2026-12-12T10:00:00Z", [
        set("squat", 10, "2026-12-12T10:00:00Z"),
      ]),
    ];
    expect(
      previousTrainingDayKey({
        history,
        exerciseIds: ["squat"],
        beforeDayKey: utcDayKey(NOW),
        dayKeyOf: utcDayKey,
      }),
    ).toBeUndefined();
  });
});

describe("memoriesAsOfDay", () => {
  it("caps bestReps to max completed reps through end of that day", () => {
    const history = [
      session("later", "2026-12-12T10:00:00Z", [
        set("squat", 12, "2026-12-12T10:00:00Z"),
      ]),
      session("prior", `${DAY_PRIOR}T10:00:00Z`, [
        set("squat", 8, `${DAY_PRIOR}T10:00:00Z`),
        set("squat", 9, `${DAY_PRIOR}T10:05:00Z`),
      ]),
    ];
    const memories = memoriesAsOfDay({
      history,
      dayKey: DAY_PRIOR,
      dayKeyOf: utcDayKey,
    });
    expect(memories.squat?.bestReps).toBe(9);
    expect(memories.squat?.lastSessionAt?.startsWith(DAY_PRIOR)).toBe(true);
  });
});

describe("profileDayDeltas", () => {
  it("reports withinPercent delta vs the prior training day for the pattern", () => {
    // beginner floor 3, intermediate 8 → span 5
    // prior best 5 → (5-3)/5 = 40%; now best 6 → 60%; delta +20
    const { graph, history, memories, currentRows, dayOpts } = squatDayPair(5, 6);
    const deltas = profileDayDeltas({
      graph,
      memories,
      history,
      now: NOW,
      index: emptyIndex,
      currentRows,
      ...dayOpts,
    });
    expect(deltas.squat).toBe(20);
  });

  it("omits delta when percent is unchanged", () => {
    const { graph, history, memories, currentRows, dayOpts } = squatDayPair(5, 5);
    const deltas = profileDayDeltas({
      graph,
      memories,
      history,
      now: NOW,
      index: emptyIndex,
      currentRows,
      ...dayOpts,
    });
    expect(deltas.squat).toBeUndefined();
  });

  it("attaches deltaPercent on level profile rows", () => {
    const { graph, history, memories, currentRows, dayOpts } = squatDayPair(5, 6);
    const rows = withProfileDayDeltas(currentRows, {
      graph,
      memories,
      history,
      now: NOW,
      index: emptyIndex,
      ...dayOpts,
    });
    const row = rows.find((r) => r.pattern === "squat");
    expect(row?.withinPercent).toBe(60);
    expect(row?.deltaPercent).toBe(20);
  });
});

describe("formatProfilePercent", () => {
  it("formats signed delta inside the percent", () => {
    expect(
      formatProfilePercent({
        tierLabel: "Beginner",
        withinPercent: 58,
        deltaPercent: 2,
      }),
    ).toBe("Beginner 58(+2)%");
    expect(
      formatProfilePercent({
        tierLabel: "Beginner",
        withinPercent: 56,
        deltaPercent: -2,
      }),
    ).toBe("Beginner 56(-2)%");
    expect(
      formatProfilePercent({ tierLabel: "Beginner", withinPercent: 58 }),
    ).toBe("Beginner 58%");
  });
});
