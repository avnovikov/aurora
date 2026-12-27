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
    ["adds one to the average", [10, 8, 9], true, 10],
    ["rounds to the nearest rep", [10, 9, 7], true, 10],
    ["rounds down below a half", [16, 20, 25], true, 21],
    ["repeats a session short of the plan", [4, 5], false, 5],
    ["stops rising at the cap", [12, 12, 12], true, 12],
    ["never goes below last time, even above the cap", [15, 15, 15], true, 15],
  ])("%s", (_name, reps, metPlan, target) => {
    expect(targetFromSession({ reps, metPlan, at: daysAgo(1) }, 12)).toBe(target);
  });

  it("stays below a higher cap", () => {
    expect(targetFromSession({ reps: [14, 14, 10], metPlan: true, at: daysAgo(1) }, 15)).toBe(14);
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

  it("starts a new harder move only after two sessions in a row at the cap (#462)", () => {
    const atCap = [12, 12, 12];
    const planAfter = (reps: number[], before?: number[], metPlan = true) => {
      const memory = trained(CHIN_UP, reps, { sessionsAtStandard: 2 }, metPlan);
      return plan({ ...memory, last: { ...memory.last!, before } }).exerciseId;
    };
    expect(planAfter(atCap)).toBe(CHIN_UP);
    expect(planAfter(atCap, [12, 11, 12])).toBe(CHIN_UP);
    expect(planAfter([10, 8, 9], atCap)).toBe(CHIN_UP);
    expect(planAfter(atCap, atCap, false)).toBe(CHIN_UP);
    expect(planAfter(atCap, atCap)).toBe(requireExercise(CHIN_UP).harderId);
  });

  it("one very good set does not skip the two sessions (#462)", () => {
    const memory = trained(CHIN_UP, [10, 8, 9], { bestReps: 14, sessionsAtStandard: 2 });
    expect(plan(memory).exerciseId).toBe(CHIN_UP);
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
