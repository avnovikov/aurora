import { describe, expect, it } from "vitest";
import { buildCurrentReadiness } from "../../src/progress/currentReadiness";
import type { SessionTemplate } from "../../src/domain/program";
import type { Exercise, ExerciseMemory } from "../../src/domain/types";
import { emptyMemory } from "../../src/session/history";

const standards = {
  novice: 1,
  beginner: 3,
  intermediate: 8,
  advanced: 12,
  elite: 20,
};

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

describe("buildCurrentReadiness", () => {
  it("includes explicit plan targets", () => {
    const graph = {
      pull_up: exercise("pull_up", "vertical_pull"),
      australian_row: exercise("australian_row", "horizontal_pull"),
    };
    graph.pull_up = {
      ...graph.pull_up!,
      easierId: "australian_row",
    };
    graph.australian_row = {
      ...graph.australian_row!,
      harderId: "pull_up",
    };
    const templates = [
      {
        id: "t1",
        name: "Strength",
        focus: "strength",
        targetExerciseIds: ["pull_up"],
        slots: [{ id: "s1", exerciseId: "australian_row" }],
      },
    ] as unknown as SessionTemplate[];
    const memories: Record<string, ExerciseMemory> = {
      australian_row: {
        ...emptyMemory("australian_row"),
        bestReps: 10,
        sessionsAtStandard: 1,
      },
    };
    const model = buildCurrentReadiness({ templates, graph, memories });
    expect(model.rows.some((r) => r.kind === "explicit")).toBe(true);
    expect(model.rows[0]?.dosePercent).toBe(50);
  });

  it("keeps the current rung on a logged move, not a declared-only harder step (#374)", () => {
    const graph = {
      hkr: {
        ...exercise("hkr", "core_compression"),
        harderId: "floor_wiper",
        standards: { novice: 3, beginner: 8, intermediate: 12, advanced: 15, elite: 20 },
      },
      floor_wiper: {
        ...exercise("floor_wiper", "core_compression"),
        easierId: "hkr",
        harderId: "hanging_wiper",
        standards: { novice: 2, beginner: 6, intermediate: 10, advanced: 12, elite: 16 },
      },
      hanging_wiper: {
        ...exercise("hanging_wiper", "core_compression"),
        easierId: "floor_wiper",
        name: "Windshield Wiper",
      },
    };
    const templates = [
      {
        id: "abs",
        name: "Abs",
        focus: "core",
        targetExerciseIds: ["hkr"],
        slots: [{ id: "s1", exerciseId: "hkr" }],
      },
    ] as unknown as SessionTemplate[];
    const memories: Record<string, ExerciseMemory> = {
      hkr: { ...emptyMemory("hkr"), bestReps: 12, loggedTier: "intermediate" },
      floor_wiper: {
        ...emptyMemory("floor_wiper"),
        bestReps: 15,
        loggedTier: "advanced",
      },
      hanging_wiper: {
        ...emptyMemory("hanging_wiper"),
        declaredTier: "novice",
        declaredAt: "2026-11-17T16:21:34.599Z",
      },
    };
    const model = buildCurrentReadiness({ templates, graph, memories });
    const row = model.rows.find((r) => r.goalId === "hkr");
    expect(row?.currentExerciseId).toBe("floor_wiper");
    expect(row?.bestReps).toBe(15);
    expect(row?.doseBar).toBe(16);
    expect(row?.criterion).not.toMatch(/Not started/);
  });
});
