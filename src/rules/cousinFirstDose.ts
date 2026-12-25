import { EXERCISE_GRAPH } from "../data/exerciseGraph";
import {
  inferTierFromBest,
  nextSkillTier,
  SKILL_TIERS,
  standardsFor,
  stepDown,
  tierIndex,
} from "../domain/skillTier";
import { resolveExerciseTiming } from "../domain/timing";
import type {
  EffortKind,
  Exercise,
  ExerciseMemory,
  ExerciseStandards,
  SkillTier,
} from "../domain/types";
import { familyOf, type StepContext } from "../plan/ladderSteps";
import { hasLoggedTrainingSignal } from "../progress/chainMap";
import {
  libraryFamilyLadderIndex,
  type FamilyLadderIndex,
} from "../progress/familyLadderIndex";
import {
  bodyFreshEvidenceTier,
  decayedBestReps,
  isBodyFresh,
} from "./bodyFreshDose";

export type CousinFirstDosePlan = {
  tier: SkillTier;
  capacity: number;
};

type CousinSample = {
  rank: number;
  tier: SkillTier;
  fraction: number;
};

/** Logged work on this move: own history, not a declared or plan tier. */
export function hasOwnTrainingLog(memory: ExerciseMemory): boolean {
  return hasLoggedTrainingSignal(memory);
}

function ladderIndex(ctx: StepContext): FamilyLadderIndex {
  return ctx.index ?? libraryFamilyLadderIndex();
}

function effortOf(exercise: Exercise): EffortKind {
  return resolveExerciseTiming(exercise).effort;
}

function cousinTier(
  memory: ExerciseMemory,
  exercise: Exercise,
  decayed: number,
  standards: ExerciseStandards,
  now: Date,
): SkillTier {
  return bodyFreshEvidenceTier(memory, exercise, now) ?? inferTierFromBest(decayed, standards);
}

function sampleCousin(
  target: Exercise,
  cousinId: string,
  ctx: StepContext,
  now: Date,
): CousinSample | null {
  if (cousinId === target.id) {
    return null;
  }
  const exercise = EXERCISE_GRAPH[cousinId];
  const memory = ctx.memories[cousinId];
  const placement = ladderIndex(ctx).byId.get(cousinId);
  if (!exercise || !memory || !placement) {
    return null;
  }
  if (!isBodyFresh(memory, now) || effortOf(exercise) !== effortOf(target)) {
    return null;
  }
  const standards = standardsFor(exercise);
  const decayed = decayedBestReps(memory, now);
  if (!standards || decayed === undefined) {
    return null;
  }
  const tier = cousinTier(memory, exercise, decayed, standards, now);
  const standard = standards[tier];
  if (standard <= 0) {
    return null;
  }
  return { rank: placement.rank, tier, fraction: decayed / standard };
}

function collectCousins(
  target: Exercise,
  ctx: StepContext,
  now: Date,
): CousinSample[] {
  const familyId = familyOf(target.id, ctx);
  if (!familyId) {
    return [];
  }
  return (ladderIndex(ctx).byFamily.get(familyId) ?? [])
    .map((member) => sampleCousin(target, member.id, ctx, now))
    .filter((sample): sample is CousinSample => sample !== null);
}

/** Lower median: even counts take the lower of the two middle values. */
function lowerMedian(values: readonly number[]): number {
  if (values.length === 0) {
    throw new Error("median needs at least one value");
  }
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)]!;
}

function medianTier(cousins: readonly CousinSample[]): SkillTier {
  const medianIndex = lowerMedian(cousins.map((cousin) => tierIndex(cousin.tier)));
  const tier = SKILL_TIERS[medianIndex];
  if (!tier) {
    throw new Error(`Unknown skill tier index: ${medianIndex}`);
  }
  return tier;
}

function adjustTierForRank(
  median: SkillTier,
  targetRank: number,
  medianCousinRank: number,
): SkillTier {
  if (targetRank > medianCousinRank) {
    return stepDown(median) ?? "novice";
  }
  if (targetRank < medianCousinRank) {
    return nextSkillTier(median) ?? "elite";
  }
  return median;
}

function averageFraction(cousins: readonly CousinSample[]): number {
  const sum = cousins.reduce((total, cousin) => total + cousin.fraction, 0);
  return sum / cousins.length;
}

/**
 * First-time dose borrowed from Body-fresh same-ladder cousins (#429).
 * Null when the target is off-ladder, has no standards, or no cousin is usable.
 */
export function cousinFirstDosePlan(
  exercise: Exercise,
  ctx: StepContext,
  now: Date = new Date(),
): CousinFirstDosePlan | null {
  const standards = standardsFor(exercise);
  const target = ladderIndex(ctx).byId.get(exercise.id);
  if (!standards || !target) {
    return null;
  }
  const cousins = collectCousins(exercise, ctx, now);
  if (cousins.length === 0) {
    return null;
  }
  const medianCousinRank = lowerMedian(cousins.map((cousin) => cousin.rank));
  const tier = adjustTierForRank(medianTier(cousins), target.rank, medianCousinRank);
  return { tier, capacity: averageFraction(cousins) * standards[tier] };
}
