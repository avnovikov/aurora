import { describe, expect, it } from "vitest";
import type { SeedSlot, StarterProgram } from "../../src/data/seed";
import { planSession } from "../../src/rules/planSession";

function programWithOverlap(): StarterProgram {
  const careSlot: SeedSlot = {
    id: "care",
    label: "Shoulder care",
    exerciseId: "wger_578",
    pattern: "mobility",
    dose: { sets: 2, reps: 10, targetRir: 3, addedLoadKg: 0 },
    restSeconds: 30,
    pinned: true,
  };
  return {
    id: "test_skill_overlap",
    name: "Skill overlap test",
    sessionLabel: "Skill overlap test",
    targetExerciseIds: ["hf_31"],
    warmupByLevel: {
      beginner: ["pulse_raiser_march", "wger_578", "ntc_push_up_plus"],
      intermediate: ["pulse_raiser_march", "wger_578", "ntc_push_up_plus"],
      advanced: ["pulse_raiser_march", "wger_578", "ntc_push_up_plus"],
    },
    cooldownStationIds: [],
    slots: [careSlot],
  };
}

describe("planSession warm-up vs work (#385)", () => {
  it("does not keep a warm-up station that is already a work slot", () => {
    const planned = planSession(
      { painJoints: [], sleepQuality: "good" },
      programWithOverlap(),
      {},
      { warmupLevel: "intermediate" },
    );
    expect(planned.work.some((w) => w.exerciseId === "wger_578")).toBe(true);
    expect(planned.warmup.every((step) => step.exerciseId !== "wger_578")).toBe(
      true,
    );
  });
});
