import { sessionAgeWeight } from "../body/aggregate";
import { EXERCISE_GRAPH } from "../data/exerciseGraph";
import {
  inferTierFromBest,
  standardsFor,
  stepDown,
} from "../domain/skillTier";
import type { Dose, Exercise, ExerciseMemory, SkillTier } from "../domain/types";
import {
  familyOf,
  workingStep,
  type LadderMember,
  type StepContext,
} from "../plan/ladderSteps";
import { ageInDays, maxOf, testedTier } from "../progress/levelEvidence";
import { libraryFamilyLadderIndex } from "../progress/familyLadderIndex";
import { PROFILE_VOTE_MIN_WEIGHT } from "../progress/profileVotes";
import { applySkillDose, effectiveSkillTier, type ApplySkillDoseOptions } from "./skillDose";

/** Body Overall freshness weight for a session timestamp. */
function bodySessionWeight(lastSessionAt: string, now: Date): number {
  return sessionAgeWeight(ageInDays(lastSessionAt, now));
}

/**
 * PB aged for dosing only (#373): Body Overall curve. No lastSessionAt → unused.
 */
export function decayedBestReps(
  memory: ExerciseMemory,
  now: Date = new Date(),
): number | undefined {
  if (memory.bestReps === undefined || !memory.lastSessionAt) {
    return undefined;
  }
  const weight = bodySessionWeight(memory.lastSessionAt, now);
  return Math.max(0, Math.floor(memory.bestReps * weight));
}

/** Same freshness gate as Progress profile votes (#333). */
export function isBodyFresh(
  memory: ExerciseMemory,
  now: Date = new Date(),
): boolean {
  if (!memory.lastSessionAt) {
    return false;
  }
  return bodySessionWeight(memory.lastSessionAt, now) >= PROFILE_VOTE_MIN_WEIGHT;
}

/**
 * Athlete-tier evidence from one move under Body freshness: tested tiers when
 * Body-fresh, plus tier inferred from decayed bestReps.
 */
export function bodyFreshEvidenceTier(
  memory: ExerciseMemory,
  exercise: Exercise,
  now: Date = new Date(),
): SkillTier | undefined {
  const tested = isBodyFresh(memory, now) ? testedTier(memory) : undefined;
  const standards = standardsFor(exercise);
  const decayed = decayedBestReps(memory, now);
  if (!standards || decayed === undefined) {
    return tested;
  }
  return maxOf([tested, inferTierFromBest(decayed, standards)]);
}

export type EasierStepDosePlan = {
  /** Tier used for standards − RIR (already one below athlete). */
  doseTier: SkillTier;
  athleteTier: SkillTier;
};

/** Working tip when `exerciseId` sits strictly below it on the family ladder. */
function workingStepAbove(
  exerciseId: string,
  ctx: StepContext,
): LadderMember | null {
  const familyId = familyOf(exerciseId, ctx);
  if (!familyId) {
    return null;
  }
  const index = ctx.index ?? libraryFamilyLadderIndex();
  const current = index.byId.get(exerciseId);
  if (!current || current.familyId !== familyId) {
    return null;
  }
  const working = workingStep(familyId, ctx);
  if (!working || current.rank >= working.rank) {
    return null;
  }
  return working;
}

/**
 * Athlete tier for an easier-than-working move: plan level, Body-fresh tip
 * evidence, and Body-fresh evidence on the easier move itself.
 */
function athleteTierForEasierStep(
  exerciseId: string,
  working: LadderMember,
  ctx: StepContext,
  now: Date,
): SkillTier | undefined {
  const workingMemory = ctx.memories[working.exercise.id];
  const tipTier =
    workingMemory && isBodyFresh(workingMemory, now)
      ? effectiveSkillTier(workingMemory, working.exercise, now)
      : undefined;

  const moveMemory = ctx.memories[exerciseId];
  const moveExercise = EXERCISE_GRAPH[exerciseId];
  const moveTier =
    moveMemory && moveExercise
      ? bodyFreshEvidenceTier(moveMemory, moveExercise, now)
      : undefined;

  return maxOf([ctx.level, tipTier, moveTier]);
}

/**
 * When `exerciseId` is strictly easier than the ladder working step, the B-day
 * / easier-step dose plan. Otherwise null (caller keeps default skill dose).
 */
export function easierStepDosePlan(
  exerciseId: string,
  ctx: StepContext,
  now: Date = new Date(),
): EasierStepDosePlan | null {
  const working = workingStepAbove(exerciseId, ctx);
  if (!working) {
    return null;
  }
  const athlete = athleteTierForEasierStep(exerciseId, working, ctx, now);
  if (athlete === undefined) {
    return null;
  }
  return {
    athleteTier: athlete,
    doseTier: stepDown(athlete) ?? "novice",
  };
}

/** Fields resolveSlot / planSession can supply when building a StepContext. */
export type StepContextFromResolveInput = {
  memories?: Readonly<Record<string, ExerciseMemory>>;
  memory: ExerciseMemory;
  exercise: Exercise;
  planLevel?: SkillTier;
  equipment?: StepContext["equipment"];
  jointHistory?: StepContext["jointHistory"];
  excluded?: readonly string[];
  history?: StepContext["history"];
  index?: StepContext["index"];
};

export function stepContextFromResolve(input: StepContextFromResolveInput): StepContext {
  return {
    memories: {
      ...(input.memories ?? {}),
      [input.exercise.id]: input.memory,
    },
    history: input.history,
    equipment: input.equipment,
    jointHistory: input.jointHistory ?? [],
    excluded: input.excluded ?? [],
    level: input.planLevel,
    index: input.index,
  };
}

/**
 * Athlete fields that map onto StepContext (e.g. AthleteState without deload).
 */
export type StepContextAthleteSource = {
  memories: Readonly<Record<string, ExerciseMemory>>;
  level?: SkillTier;
  equipment?: StepContext["equipment"];
  excluded?: readonly string[];
  jointHistory?: StepContext["jointHistory"];
  history?: StepContext["history"];
};

/** Build StepContext from athlete filters plus the move currently being dosed. */
export function stepContextFromAthlete(
  athlete: StepContextAthleteSource,
  memory: ExerciseMemory,
  exercise: Exercise,
): StepContext {
  return stepContextFromResolve({
    memories: athlete.memories,
    memory,
    exercise,
    planLevel: athlete.level,
    equipment: athlete.equipment,
    excluded: athlete.excluded,
    jointHistory: athlete.jointHistory,
    history: athlete.history,
  });
}

/**
 * Skill dose that applies the easier-step plan (#373) when the move sits below
 * the working step; otherwise the normal capped path.
 */
export function applySkillDoseForContext(
  dose: Dose,
  exercise: Exercise,
  memory: ExerciseMemory,
  ctx: StepContext,
  options?: ApplySkillDoseOptions & { now?: Date },
): { dose: Dose; tier: SkillTier; applied: boolean } {
  const { now = new Date(), ...doseOptions } = options ?? {};
  const plan = easierStepDosePlan(exercise.id, ctx, now);
  if (!plan) {
    return applySkillDose(dose, exercise, memory, doseOptions);
  }
  return applySkillDose(dose, exercise, memory, {
    ...doseOptions,
    forceTier: plan.doseTier,
    skipDoseCap: true,
  });
}
