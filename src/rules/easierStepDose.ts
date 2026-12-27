import { EXERCISE_GRAPH } from "../data/exerciseGraph";
import { isGuarded } from "../data/guardedRungs";
import { stepDown } from "../domain/skillTier";
import type { Dose, Exercise, ExerciseMemory, SkillTier } from "../domain/types";
import {
  familyOf,
  workingStep,
  type LadderMember,
  type StepContext,
} from "../plan/ladderSteps";
import { libraryFamilyLadderIndex } from "../progress/familyLadderIndex";
import { maxOf } from "../progress/levelEvidence";
import { bodyFreshEvidenceTier, isBodyFresh } from "./bodyFreshDose";
import { cousinFirstDosePlan, hasOwnTrainingLog } from "./cousinFirstDose";
import { doseAt, isSetByHand } from "./rungProgress";
import { applySkillDose, effectiveSkillTier, type ApplySkillDoseOptions } from "./skillDose";

export {
  bodyFreshEvidenceTier,
  decayedBestReps,
  isBodyFresh,
} from "./bodyFreshDose";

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

function applyCousinFirstDose(
  dose: Dose,
  exercise: Exercise,
  memory: ExerciseMemory,
  ctx: StepContext,
  now: Date,
  doseOptions: ApplySkillDoseOptions,
): { dose: Dose; tier: SkillTier; applied: boolean } | null {
  if (hasOwnTrainingLog(memory)) {
    return null;
  }
  const cousin = cousinFirstDosePlan(exercise, ctx, now);
  if (!cousin) {
    return null;
  }
  return applySkillDose(dose, exercise, memory, {
    ...doseOptions,
    forceTier: cousin.tier,
    skipDoseCap: true,
    capacityReps: cousin.capacity,
  });
}

/**
 * Skill dose for the planner: cousin first-time (#429), then easier-step (#373),
 * otherwise the normal capped path. Own logged history skips the cousin borrow.
 */
export function applySkillDoseForContext(
  dose: Dose,
  exercise: Exercise,
  memory: ExerciseMemory,
  ctx: StepContext,
  options?: ApplySkillDoseOptions & { now?: Date },
): { dose: Dose; tier: SkillTier; applied: boolean } {
  const { now = new Date(), ...doseOptions } = options ?? {};
  if (memory.rung) {
    return applySkillDose(dose, exercise, memory, doseOptions);
  }
  const planned = firstOrEasierDose(dose, exercise, memory, ctx, now, doseOptions);
  return isGuarded(exercise.id) && !isSetByHand(memory) ? withGuardedStart(planned, exercise) : planned;
}

/** A guarded step without results of its own starts at its intermediate dose at most; its sessions raise it. */
function withGuardedStart<T extends { dose: Dose }>(planned: T, exercise: Exercise): T {
  const reps = Math.min(planned.dose.reps, doseAt(exercise, "intermediate"));
  return { ...planned, dose: { ...planned.dose, reps } };
}

function firstOrEasierDose(
  dose: Dose,
  exercise: Exercise,
  memory: ExerciseMemory,
  ctx: StepContext,
  now: Date,
  doseOptions: ApplySkillDoseOptions,
): { dose: Dose; tier: SkillTier; applied: boolean } {
  const cousinDose = applyCousinFirstDose(
    dose,
    exercise,
    memory,
    ctx,
    now,
    doseOptions,
  );
  if (cousinDose) {
    return cousinDose;
  }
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
