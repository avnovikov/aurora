import { describe, expect, it } from "vitest";
import { requireExercise } from "../../src/data/exerciseGraph";
import { nextLevelGoal } from "../../src/progress/nextLevelGoal";

describe("next level goal (#462)", () => {
  it("is the first level the best set has not reached", () => {
    const row = requireExercise("hf_39");
    const { intermediate, elite } = row.standards!;
    expect(nextLevelGoal(row, intermediate - 1)).toEqual({ tier: "intermediate", reps: intermediate });
    expect(nextLevelGoal(row, intermediate)?.tier).toBe("advanced");
    expect(nextLevelGoal(row, elite)).toBeUndefined();
  });

  it("leaves out holds and guarded skill steps", () => {
    expect(nextLevelGoal(requireExercise("ntc_australian_pull_up_hold"), 5)).toBeUndefined();
    expect(nextLevelGoal(requireExercise("hf_129"), 5)).toBeUndefined();
  });
});
