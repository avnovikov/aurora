import { describe, expect, it } from "vitest";
import { EXERCISE_GRAPH } from "../../src/data/exerciseGraph";
import type { ExerciseMemory } from "../../src/domain/types";
import { workingStep, type StepContext } from "../../src/plan/ladderSteps";
import {
  applySkillDoseForContext,
  decayedBestReps,
  easierStepDosePlan,
  isBodyFresh,
} from "../../src/rules/easierStepDose";
import { applySkillDose } from "../../src/rules/skillDose";
import { REP_CAP } from "../../src/rules/doseCaps";

const NOW = new Date("2026-12-12T12:00:00.000Z");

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

/** Age far past Body Overall so sessionAgeWeight < PROFILE_VOTE_MIN_WEIGHT. */
function staleIso(): string {
  return new Date(NOW.getTime() - 800 * 86_400_000).toISOString();
}

function baseCtx(memories: Record<string, ExerciseMemory>, level?: StepContext["level"]): StepContext {
  return {
    memories,
    jointHistory: [],
    excluded: [],
    level,
  };
}

describe("easierStepDose", () => {
  it("decays bestReps by sessionAgeWeight when lastSessionAt is set", () => {
    const mem = memory("hf_87", {
      bestReps: 50,
      lastSessionAt: freshIso(1),
    });
    expect(decayedBestReps(mem, NOW)).toBe(50);
    expect(isBodyFresh(mem, NOW)).toBe(true);
  });

  it("ignores PB without lastSessionAt for decayed evidence", () => {
    expect(decayedBestReps(memory("hf_87", { bestReps: 50 }), NOW)).toBeUndefined();
  });

  it("doses Glute bridge march at advanced (~53) when Hip Thrust tip is elite and fresh", () => {
    const march = EXERCISE_GRAPH.ntc_glute_bridge_march!;
    const tip = memory("hf_87", {
      bestReps: 50,
      loggedTier: "elite",
      lastSessionAt: freshIso(2),
    });
    const ctx = baseCtx({ hf_87: tip }, "intermediate");
    const plan = easierStepDosePlan("ntc_glute_bridge_march", ctx, NOW);
    expect(plan).toEqual({ athleteTier: "elite", doseTier: "advanced" });

    const dosed = applySkillDoseForContext(
      { sets: 3, reps: 8, targetRir: 2, addedLoadKg: 0 },
      march,
      memory("ntc_glute_bridge_march"),
      ctx,
      { now: NOW },
    );
    // First-time march borrows the fresh Hip Thrust cousin (#429), not easier-step 53.
    expect(dosed.tier).toBe("elite");
    expect(dosed.dose.reps).toBe(75);
    expect(dosed.dose.reps).toBeGreaterThan(REP_CAP.advanced);
  });

  it("doses Supported Split Squat at advanced (~26) when squat tip is elite and fresh", () => {
    const split = EXERCISE_GRAPH.wger_2557!;
    const ctx = baseCtx({}, "intermediate");
    const working = workingStep("squat_single", ctx);
    expect(working).toBeDefined();
    expect(working!.rank).toBeGreaterThan(0);
    ctx.memories[working!.exercise.id] = memory(working!.exercise.id, {
      loggedTier: "elite",
      lastSessionAt: freshIso(1),
    });
    const plan = easierStepDosePlan("wger_2557", ctx, NOW);
    expect(plan?.athleteTier).toBe("elite");
    expect(plan?.doseTier).toBe("advanced");

    const dosed = applySkillDoseForContext(
      { sets: 4, reps: 8, targetRir: 2, addedLoadKg: 0 },
      split,
      memory("wger_2557"),
      ctx,
      { now: NOW },
    );
    // standards.advanced 28 − RIR 2
    expect(dosed.dose.reps).toBe(26);
  });

  it("does not use a stale working-step tip for athlete tier", () => {
    const tip = memory("hf_87", {
      bestReps: 50,
      loggedTier: "elite",
      lastSessionAt: staleIso(),
    });
    const ctx = baseCtx({ hf_87: tip }, "intermediate");
    const plan = easierStepDosePlan("ntc_glute_bridge_march", ctx, NOW);
    // Plan level intermediate only → dose beginner
    expect(plan).toEqual({ athleteTier: "intermediate", doseTier: "beginner" });
  });

  it("raises athlete tier from decayed PB on the easier move", () => {
    const march = EXERCISE_GRAPH.ntc_glute_bridge_march!;
    // Full-weight PB clears elite (83); plan level alone is beginner.
    const move = memory("ntc_glute_bridge_march", {
      bestReps: 90,
      lastSessionAt: freshIso(1),
    });
    const ctx = baseCtx({ ntc_glute_bridge_march: move }, "elite");
    const plan = easierStepDosePlan("ntc_glute_bridge_march", ctx, NOW);
    expect(plan).toEqual({ athleteTier: "elite", doseTier: "advanced" });
    const dosed = applySkillDoseForContext(
      { sets: 3, reps: 8, targetRir: 2, addedLoadKg: 0 },
      march,
      move,
      ctx,
      { now: NOW },
    );
    expect(dosed.dose.reps).toBe(53);
  });

  it("keeps REP_CAP on the working-step / same-rank path", () => {
    const thrust = EXERCISE_GRAPH.hf_87!;
    const tip = memory("hf_87", {
      bestReps: 50,
      loggedTier: "elite",
      lastSessionAt: freshIso(1),
    });
    const ctx = baseCtx({ hf_87: tip }, "elite");
    expect(easierStepDosePlan("hf_87", ctx, NOW)).toBeNull();

    const dosed = applySkillDoseForContext(
      { sets: 3, reps: 8, targetRir: 2, addedLoadKg: 0 },
      thrust,
      tip,
      ctx,
      { now: NOW },
    );
    const capped = applySkillDose(
      { sets: 3, reps: 8, targetRir: 2, addedLoadKg: 0 },
      thrust,
      tip,
    );
    expect(dosed.dose.reps).toBe(capped.dose.reps);
    expect(dosed.dose.reps).toBeLessThanOrEqual(REP_CAP.elite);
  });
});
