import { expect, it } from "vitest";
import { requireExercise } from "../../src/data/exerciseGraph";
import { memoryAtLevel } from "../../src/plan/levelDeclare";
import { emptyMemory } from "../../src/progress/levelEvidence";
import { shouldAdvanceProgression } from "../../src/rules/skillDose";

const tuck = requireExercise("hf_32");

it("does not advance a move on the plan level alone (#443)", () => {
  expect(shouldAdvanceProgression(tuck, memoryAtLevel(undefined, tuck, "elite"))).toBe(false);
});

it("advances on logged results or a level set on the move itself", () => {
  const empty = emptyMemory(tuck.id);
  expect(shouldAdvanceProgression(tuck, { ...empty, bestReps: tuck.standards!.advanced })).toBe(true);
  expect(shouldAdvanceProgression(tuck, { ...empty, loggedTier: "advanced" })).toBe(true);
  expect(shouldAdvanceProgression(tuck, { ...empty, declaredTier: "advanced" })).toBe(true);
});
