import { describe, expect, it } from "vitest";
import { EXERCISE_GRAPH, requireExercise } from "../../src/data/exerciseGraph";
import type { ExerciseMemory, Readiness } from "../../src/domain/types";
import { targetFromSession } from "../../src/rules/lastSessionDose";
import { resolveSlot } from "../../src/rules/resolveSlot";
import { emptyMemory } from "../../src/session/history";

const CHIN_UP = "ntc_australian_chin_up";
const DAY_MS = 86_400_000;
const good: Readiness = { sleepQuality: "good", painJoints: [] };
const daysAgo = (days: number): string => new Date(Date.now() - days * DAY_MS).toISOString();

function trained(id: string, reps: number[], extra: Partial<ExerciseMemory> = {}, metPlan = true, days = 3): ExerciseMemory {
  const at = daysAgo(days);
  return { ...emptyMemory(id), bestReps: Math.max(...reps), lastSessionAt: at, last: { reps, metPlan, at }, ...extra };
}

function plan(memory: ExerciseMemory, options: { readiness?: Readiness; pinned?: boolean; others?: ExerciseMemory[] } = {}) {
  const { readiness = good, pinned = false, others = [] } = options;
  return resolveSlot({
    exercise: requireExercise(memory.exerciseId),
    memory,
    memories: Object.fromEntries([memory, ...others].map((item) => [item.exerciseId, item])),
    readiness,
    dose: { sets: 3, reps: 8, targetRir: 2, addedLoadKg: 0 },
    pinned,
    weakLinks: [],
    graph: EXERCISE_GRAPH,
  });
}

describe("target from the last session (#459)", () => {
  it.each([
    ["adds up to more than last time", [10, 8, 9], true, 10],
    ["evens out a falling session", [10, 9, 7], true, 9],
    ["repeats a session short of the plan", [4, 5], false, 5],
    ["stops rising at the cap", [12, 12, 12], true, 12],
    ["never goes below last time, even above the cap", [15, 15, 15], true, 15],
  ])("%s", (_name, reps, metPlan, target) => {
    expect(targetFromSession({ reps, metPlan, at: daysAgo(1) }, 12)).toBe(target);
  });
});

describe("planning from the last session (#459)", () => {
  it("asks for more than the last session and says why", () => {
    const planned = plan(trained(CHIN_UP, [10, 8, 9]));
    expect(planned.dose.reps).toBe(10);
    expect(planned.reason).toContain("last time 10 / 8 / 9");
  });

  it("goes back to the Library dose after a long break, on a light day and for a pinned slot", () => {
    expect(plan(trained(CHIN_UP, [10, 8, 9], {}, true, 43)).dose.reps).toBe(7);
    expect(plan(trained(CHIN_UP, [10, 8, 9]), { readiness: { ...good, sleepQuality: "poor" } }).dose.reps).toBeLessThan(10);
    expect(plan(trained(CHIN_UP, [10, 8, 9]), { pinned: true }).dose.reps).toBe(8);
  });

  it("raises the reps to the cap before a new harder move", () => {
    const practised = { sessionsAtStandard: 2 };
    expect(plan(trained(CHIN_UP, [10, 8, 9], practised)).exerciseId).toBe(CHIN_UP);
    expect(plan(trained(CHIN_UP, [12, 12, 12], practised)).exerciseId).not.toBe(CHIN_UP);
    expect(plan(trained(CHIN_UP, [12, 12, 12], practised, false)).exerciseId).toBe(CHIN_UP);
  });

  it("keeps a harder move the athlete already trains", () => {
    const harderId = requireExercise(CHIN_UP).harderId!;
    const planned = plan(trained(CHIN_UP, [10, 8, 9], { sessionsAtStandard: 2 }), { others: [trained(harderId, [10, 8, 6])] });
    expect(planned.exerciseId).toBe(harderId);
    expect(planned.dose.reps).toBe(9);
  });

  it("leaves holds to their own rules", () => {
    const id = "ntc_australian_pull_up_hold";
    const memory = trained(id, [20, 20, 20]);
    expect(plan(memory).dose).toEqual(plan({ ...memory, last: undefined }).dose);
  });
});
