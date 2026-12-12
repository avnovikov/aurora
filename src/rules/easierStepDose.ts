import { sessionAgeWeight } from "../body/aggregate";
import { EXERCISE_GRAPH } from "../data/exerciseGraph";
import {
  inferTierFromBest,
  maxTier,
  standardsFor,
  stepDown,
} from "../domain/skillTier";
import type { Dose, Exercise, ExerciseMemory, SkillTier } from "../domain/types";
import {
  familyOf,
  workingStep,
  type StepContext,
} from "../plan/ladderSteps";
import { ageInDays, testedTier } from "../progress/levelEvidence";
import { libraryFamilyLadderIndex } from "../progress/familyLadderIndex";
import { PROFILE_VOTE_MIN_WEIGHT } from "../progress/profileVotes";
import { applySkillDose, effectiveSkillTier, type ApplySkillDoseOptions } from "./skillDose";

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
  const weight = sessionAgeWeight(ageInDays(memory.lastSessionAt, now));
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
  return sessionAgeWeight(ageInDays(memory.lastSessionAt, now)) >= PROFILE_VOTE_MIN_WEIGHT;
}

/** Prefer the higher defined tier; either side may be unset. */
function raiseOptionalTier(
  current: SkillTier | undefined,
  next: SkillTier | undefined,
): SkillTier | undefined {
  if (current === undefined) {
    return next;
  }
  if (next === undefined) {
    return current;
  }
  return maxTier(current, next);
}

/**
 * Evidence on one move for easier-step athlete tier: Body-fresh tested tiers
 * plus tier inferred from decayed bestReps.
 */
export function fresherMoveEvidenceTier(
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
  return raiseOptionalTier(tested, inferTierFromBest(decayed, standards));
}

export type EasierStepDosePlan = {
  /** Tier used for standards − RIR (already one below athlete). */
  doseTier: SkillTier;
  athleteTier: SkillTier;
};

/**
 * When `exerciseId` is strictly easier than the ladder working step, the B-day
 * / easier-step dose plan. Otherwise null (caller keeps default skill dose).
 */
export function easierStepDosePlan(
  exerciseId: string,
  ctx: StepContext,
  now: Date = new Date(),
): EasierStepDosePlan | null {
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

  let athlete: SkillTier | undefined = ctx.level;

  const workingMemory = ctx.memories[working.exercise.id];
  if (workingMemory && isBodyFresh(workingMemory, now)) {
    athlete = raiseOptionalTier(
      athlete,
      effectiveSkillTier(workingMemory, working.exercise, now),
    );
  }

  const moveMemory = ctx.memories[exerciseId];
  const moveExercise = EXERCISE_GRAPH[exerciseId];
  if (moveMemory && moveExercise) {
    athlete = raiseOptionalTier(
      athlete,
      fresherMoveEvidenceTier(moveMemory, moveExercise, now),
    );
  }

  if (athlete === undefined) {
    return null;
  }
  return {
    athleteTier: athlete,
    doseTier: stepDown(athlete) ?? "novice",
  };
}

/** StepContext fields resolveSlot / planSession can supply from ResolveInput. */
export function stepContextFromResolve(input: {
  memories?: Readonly<Record<string, ExerciseMemory>>;
  memory: ExerciseMemory;
  exercise: Exercise;
  planLevel?: SkillTier;
  equipment?: StepContext["equipment"];
  jointHistory?: StepContext["jointHistory"];
  excluded?: readonly string[];
  history?: StepContext["history"];
  index?: StepContext["index"];
}): StepContext {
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
