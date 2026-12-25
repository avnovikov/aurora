import { describe, expect, it } from "vitest";
import { EXERCISE_GRAPH } from "../../src/data/exerciseGraph";
import { SESSION_TEMPLATES, templateToStarter } from "../../src/data/seed";
import type { ExerciseMemory, SkillTier } from "../../src/domain/types";
import type { StepContext } from "../../src/plan/ladderSteps";
import { cousinFirstDosePlan } from "../../src/rules/cousinFirstDose";
import { REP_CAP } from "../../src/rules/doseCaps";
import { applySkillDoseForContext } from "../../src/rules/easierStepDose";
import { planSession } from "../../src/rules/planSession";
import { applySkillDose } from "../../src/rules/skillDose";

const NOW = new Date("2026-12-25T12:00:00.000Z");
const TEMPLATE_DOSE = { sets: 3, reps: 8, targetRir: 2, addedLoadKg: 0 };

function memory(
  exerciseId: string,
  partial: Partial<ExerciseMemory> = {},
): ExerciseMemory {
  return {
    exerciseId,
    sessionsAtStandard: 0,
    sessionsBelowFloor: 0,
    lastAddedLoadKg: 0,
    weakLinkSessionsRemaining: 0,
    ...partial,
  };
}

function freshIso(daysAgo = 1): string {
  return new Date(NOW.getTime() - daysAgo * 86_400_000).toISOString();
}

function staleIso(): string {
  return new Date(NOW.getTime() - 800 * 86_400_000).toISOString();
}

function logged(
  exerciseId: string,
  bestReps: number,
  loggedTier: SkillTier,
  lastSessionAt: string = freshIso(1),
): ExerciseMemory {
  return memory(exerciseId, { bestReps, loggedTier, lastSessionAt });
}

function baseCtx(memories: Record<string, ExerciseMemory>): StepContext {
  return { memories, jointHistory: [], excluded: [] };
}

describe("cousinFirstDose (#429)", () => {
  it("picks the median cousin tier and steps up when the target is easier", () => {
    const knee = EXERCISE_GRAPH.ntc_knee_push_up!;
    const plan = cousinFirstDosePlan(
      knee,
      baseCtx({ hf_2: logged("hf_2", 22, "intermediate") }),
      NOW,
    );
    // Standard push-up rank 4, knee rank 2 → easier → intermediate + 1 = advanced.
    expect(plan).toEqual({ tier: "advanced", capacity: 29 });
  });

  it("steps the median tier down when the target is harder than cousin rank", () => {
    const standard = EXERCISE_GRAPH.hf_2!;
    const plan = cousinFirstDosePlan(
      standard,
      baseCtx({ ntc_knee_push_up: logged("ntc_knee_push_up", 17, "beginner") }),
      NOW,
    );
    // Knee rank 2, standard rank 4 → harder → beginner − 1 = novice.
    expect(plan).toEqual({ tier: "novice", capacity: 11 });
  });

  it("averages cousin capacity fractions onto the chosen target tier", () => {
    const knee = EXERCISE_GRAPH.ntc_knee_push_up!;
    const plan = cousinFirstDosePlan(
      knee,
      baseCtx({
        hf_2: logged("hf_2", 22, "intermediate"),
        hf_1: logged("hf_1", 17, "beginner"),
      }),
      NOW,
    );
    // Lower-median tier beginner and rank 0; knee is harder → novice at full fraction.
    expect(plan).toEqual({ tier: "novice", capacity: 11 });
  });

  it("ignores stale, mixed-effort, and the target itself as cousins", () => {
    const knee = EXERCISE_GRAPH.ntc_knee_push_up!;
    const ctx = baseCtx({
      ntc_knee_push_up: memory("ntc_knee_push_up", {
        bestReps: 20,
        lastSessionAt: freshIso(1),
      }),
      hf_2: logged("hf_2", 22, "intermediate", staleIso()),
      ntc_australian_pull_up_hold: memory("ntc_australian_pull_up_hold", {
        bestReps: 40,
        lastSessionAt: freshIso(1),
      }),
    });
    expect(cousinFirstDosePlan(knee, ctx, NOW)).toBeNull();
  });

  it("doses first-time knee push-up from a fresh standard push-up cousin, without REP_CAP", () => {
    const knee = EXERCISE_GRAPH.ntc_knee_push_up!;
    const firstTime = memory("ntc_knee_push_up");
    expect(applySkillDose(TEMPLATE_DOSE, knee, firstTime).dose.reps).toBe(REP_CAP.beginner);

    const dosed = applySkillDoseForContext(
      TEMPLATE_DOSE,
      knee,
      firstTime,
      baseCtx({ hf_2: logged("hf_2", 22, "intermediate") }),
      { now: NOW },
    );
    expect(dosed.tier).toBe("advanced");
    expect(dosed.dose.reps).toBe(27);
    expect(dosed.dose.reps).toBeGreaterThan(REP_CAP.beginner);
  });

  it("lets own logged history keep the current dose path", () => {
    const standard = EXERCISE_GRAPH.hf_2!;
    const own = logged("hf_2", 20, "intermediate");
    const ctx = baseCtx({
      hf_2: own,
      hf_1: logged("hf_1", 17, "beginner"),
    });
    const current = applySkillDose(TEMPLATE_DOSE, standard, own);
    const dosed = applySkillDoseForContext(TEMPLATE_DOSE, standard, own, ctx, { now: NOW });
    expect(dosed.dose.reps).toBe(current.dose.reps);
    expect(dosed.tier).toBe(current.tier);
  });

  it("keeps the current first-time dose when no usable cousins exist", () => {
    const knee = EXERCISE_GRAPH.ntc_knee_push_up!;
    const firstTime = memory("ntc_knee_push_up");
    const current = applySkillDose(TEMPLATE_DOSE, knee, firstTime);
    const dosed = applySkillDoseForContext(
      TEMPLATE_DOSE,
      knee,
      firstTime,
      baseCtx({}),
      { now: NOW },
    );
    expect(dosed.dose.reps).toBe(current.dose.reps);
    expect(dosed.dose.reps).toBe(12);
  });

  it("moves first-time bent-knee Australian off the beginner table when cousins exist", () => {
    const australian = EXERCISE_GRAPH.ntc_bent_knee_australian_pull_up!;
    const firstTime = memory("ntc_bent_knee_australian_pull_up");
    expect(applySkillDose(TEMPLATE_DOSE, australian, firstTime).dose.reps).toBe(7);

    const dosed = applySkillDoseForContext(
      TEMPLATE_DOSE,
      australian,
      firstTime,
      baseCtx({
        ntc_australian_chin_up: logged("ntc_australian_chin_up", 13, "intermediate"),
      }),
      { now: NOW },
    );
    // Chin rank 2, bent-knee rank 1 → easier → advanced 20 − RIR 2 = 18
    expect(dosed.dose.reps).toBe(18);
  });

  it("changes planSession work dose for a first-time move with cousins", () => {
    const starter = templateToStarter(SESSION_TEMPLATES[0]!);
    const program = {
      ...starter,
      slots: [
        {
          ...starter.slots[0]!,
          exerciseId: "ntc_knee_push_up",
          pattern: "horizontal_push" as const,
          dose: TEMPLATE_DOSE,
          pinned: false,
        },
      ],
    };
    const session = planSession(
      { painJoints: [], sleepQuality: "good" },
      program,
      { hf_2: logged("hf_2", 22, "intermediate", new Date().toISOString()) },
    );
    expect(session.work[0]?.exerciseId).toBe("ntc_knee_push_up");
    expect(session.work[0]?.dose.reps).toBe(27);
  });
});
