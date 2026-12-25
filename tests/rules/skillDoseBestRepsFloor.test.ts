import { describe, expect, it } from "vitest";
import type { Exercise, ExerciseMemory } from "../../src/domain/types";
import { applySkillDose } from "../../src/rules/skillDose";

function exercise(
  partial: Partial<Exercise> & Pick<Exercise, "id" | "name" | "standards">,
): Exercise {
  return {
    pattern: "hinge",
    type: "dynamic",
    muscles: [{ group: "hamstrings", role: "primary" }],
    joints: ["knee"],
    ...partial,
  };
}

function memory(
  partial: Partial<ExerciseMemory> & Pick<ExerciseMemory, "exerciseId">,
): ExerciseMemory {
  return {
    sessionsAtStandard: 0,
    sessionsBelowFloor: 0,
    lastAddedLoadKg: 0,
    weakLinkSessionsRemaining: 0,
    ...partial,
  };
}

describe("applySkillDose bestReps floor (#342)", () => {
  it("does not prescribe below proven bestReps before the tier cap", () => {
    const nordic = exercise({
      id: "nordic",
      name: "Nordic curl",
      standards: { novice: 1, beginner: 1, intermediate: 3, advanced: 7, elite: 12 },
    });
    const result = applySkillDose(
      { sets: 3, reps: 5, targetRir: 2, addedLoadKg: 0 },
      nordic,
      memory({
        exerciseId: "nordic",
        bestReps: 3,
        loggedTier: "intermediate",
      }),
      { provenBestFloor: true },
    );
    // standards[intermediate] − RIR 2 = 1; proven last-set max floors at 3.
    expect(result.dose.reps).toBe(3);
    expect(result.tier).toBe("intermediate");
  });

  it("default dosing honors RIR instead of prescribing at proven bestReps", () => {
    const nordic = exercise({
      id: "nordic",
      name: "Nordic curl",
      standards: { novice: 1, beginner: 1, intermediate: 3, advanced: 7, elite: 12 },
    });
    const result = applySkillDose(
      { sets: 3, reps: 5, targetRir: 2, addedLoadKg: 0 },
      nordic,
      memory({
        exerciseId: "nordic",
        bestReps: 3,
        loggedTier: "intermediate",
      }),
    );
    expect(result.dose.reps).toBe(1);
  });
});
