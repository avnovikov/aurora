import { describe, expect, it } from "vitest";
import { EXERCISE_GRAPH, PLANNABLE_EXERCISES } from "../../src/data/exerciseGraph";
import { SESSION_TEMPLATES, templateToStarter } from "../../src/data/seed";
import { tierIndex } from "../../src/domain/skillTier";
import type { ExerciseMemory } from "../../src/domain/types";
import { familyOf } from "../../src/plan/ladderSteps";
import { hasTrainingSignal } from "../../src/progress/chainMap";
import { planSession } from "../../src/rules/planSession";

const readiness = { painJoints: [], sleepQuality: "fair" } as const;
const legs = templateToStarter(SESSION_TEMPLATES.find((t) => t.id === "tmpl_legs")!);

function memory(exerciseId: string, over: Partial<ExerciseMemory>): ExerciseMemory {
  return {
    exerciseId,
    sessionsAtStandard: 0,
    sessionsBelowFloor: 0,
    lastAddedLoadKg: 0,
    weakLinkSessionsRemaining: 0,
    ...over,
  };
}

function loggedMemoriesFor(exerciseIds: readonly string[]): Record<string, ExerciseMemory> {
  return Object.fromEntries(
    exerciseIds.map((id) => [id, memory(id, { bestReps: 8, sessionsAtStandard: 1 })]),
  );
}

function isNeverLogged(
  exerciseId: string,
  memories: Record<string, ExerciseMemory>,
): boolean {
  const row = memories[exerciseId];
  return !hasTrainingSignal(row) && row?.bestReps === undefined;
}

describe("planSession one never-logged work move (#428)", () => {
  it("leaves the plan when a work move is already never-logged", () => {
    const baseline = planSession(readiness, legs, {});
    const again = planSession(readiness, legs, {});
    expect(again.work.map((item) => item.exerciseId)).toEqual(
      baseline.work.map((item) => item.exerciseId),
    );
    expect(baseline.work.some((item) => isNeverLogged(item.exerciseId, {}))).toBe(true);
  });

  it("swaps one logged slot to a never-logged move that is not harder", () => {
    const planned = planSession(readiness, legs, {});
    const memories = loggedMemoriesFor(planned.work.map((item) => item.exerciseId));
    expect(planned.work.every((item) => hasTrainingSignal(memories[item.exerciseId]))).toBe(
      true,
    );

    const session = planSession(readiness, legs, memories);
    const swapped = session.work.filter(
      (item, index) => item.exerciseId !== planned.work[index]!.exerciseId,
    );
    expect(swapped).toHaveLength(1);
    const fresh = swapped[0]!;
    expect(isNeverLogged(fresh.exerciseId, memories)).toBe(true);
    const original = planned.work.find((item) => item.slotId === fresh.slotId)!;
    const slot = legs.slots.find((entry) => entry.id === fresh.slotId)!;
    expect(EXERCISE_GRAPH[fresh.exerciseId]?.pattern).toBe(slot.pattern);
    expect(tierIndex(EXERCISE_GRAPH[fresh.exerciseId]!.difficulty)).toBeLessThanOrEqual(
      tierIndex(EXERCISE_GRAPH[original.exerciseId]!.difficulty),
    );
    expect(session.work.map((item) => item.exerciseId)).not.toContain(original.exerciseId);
  });

  it("prefers a same-family unused easier-or-same never-logged move", () => {
    const planned = planSession(readiness, legs, {});
    const memories = loggedMemoriesFor(planned.work.map((item) => item.exerciseId));
    const session = planSession(readiness, legs, memories);
    const changedIndex = session.work.findIndex(
      (item, index) => item.exerciseId !== planned.work[index]!.exerciseId,
    );
    expect(changedIndex).toBeGreaterThanOrEqual(0);
    const original = planned.work[changedIndex]!;
    const fresh = session.work[changedIndex]!;
    const family = familyOf(original.exerciseId);
    if (family) {
      expect(familyOf(fresh.exerciseId)).toBe(family);
    }
  });

  it("keeps the original plan when no safe never-logged alternate exists", () => {
    const planned = planSession(readiness, legs, {});
    const memories = loggedMemoriesFor(planned.work.map((item) => item.exerciseId));
    const excluded = PLANNABLE_EXERCISES.map((exercise) => exercise.id).filter((id) =>
      isNeverLogged(id, memories),
    );
    const session = planSession(readiness, legs, memories, { excluded });
    expect(session.work.map((item) => item.exerciseId)).toEqual(
      planned.work.map((item) => item.exerciseId),
    );
  });

  it("does not swap in a move that needs missing equipment", () => {
    const planned = planSession(readiness, legs, {}, { equipment: [] });
    const memories = loggedMemoriesFor(planned.work.map((item) => item.exerciseId));
    const session = planSession(readiness, legs, memories, { equipment: [] });
    for (const item of session.work) {
      const needs = EXERCISE_GRAPH[item.exerciseId]?.requires ?? [];
      expect(needs).toEqual([]);
    }
  });
});
