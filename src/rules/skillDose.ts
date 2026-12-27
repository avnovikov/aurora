import { clampToPrescription } from "../domain/prescription";
import {
  inferTierFromBest,
  maxTier,
  standardsFor,
  workingRepsForTier,
} from "../domain/skillTier";
import type {
  Dose,
  Exercise,
  ExerciseMemory,
  ExerciseStandards,
  LastSession,
  SkillTier,
} from "../domain/types";
import { evidenceTier } from "../progress/levelEvidence";
import { isGuarded } from "../data/guardedRungs";
import { capDose, doseCap, rirForTier } from "./doseCaps";
import { followsLastSession, reachedCapTwice, recentSession, targetFromSession } from "./lastSessionDose";
import { isRungOwned } from "./rungProgress";

const DEFAULT_TIER: SkillTier = "beginner";

/**
 * Effective skill tier from evidence (#112): tested, live inferred and plan
 * default, plus best reps against standards for memories not yet migrated.
 */
export function effectiveSkillTier(
  memory: ExerciseMemory,
  exercise: Exercise,
  now: Date = new Date(),
): SkillTier {
  let tier: SkillTier = evidenceTier(memory, now) ?? DEFAULT_TIER;
  const standards = standardsFor(exercise);
  if (standards && memory.bestReps !== undefined && !memory.rung) {
    tier = maxTier(tier, inferTierFromBest(memory.bestReps, standards));
  }
  return tier;
}

export type ApplySkillDoseOptions = {
  /** Advance only: never dose below proven bestReps on the target move (#342). */
  provenBestFloor?: boolean;
  /** Use this tier instead of `effectiveSkillTier` (#373 easier-step). */
  forceTier?: SkillTier;
  /** Skip REP_CAP / hold dose caps (#373 easier-step, #429 cousin first-dose). */
  skipDoseCap?: boolean;
  /** Cousin first-dose: work from mapped capacity instead of the tier table (#429). */
  capacityReps?: number;
  /** Light or deload day: the last session does not set the target (#459). */
  isEasyDay?: boolean;
  now?: Date;
};

/** Working units from a mapped cousin capacity (#429). */
function workingRepsFromCapacity(capacity: number, targetRir: number): number {
  if (!Number.isFinite(capacity)) {
    throw new Error(`capacity must be finite; got ${capacity}`);
  }
  return Math.max(1, Math.round(capacity) - targetRir);
}

/**
 * Tier table − RIR, then optional proven-best floor and dose cap.
 * Easier-step (`skipDoseCap`) skips both floor and cap (#373 / #376 Bugbot).
 */
function workingRepsForDose(
  standards: ExerciseStandards,
  tier: SkillTier,
  targetRir: number,
  exercise: Exercise,
  memory: ExerciseMemory,
  options: ApplySkillDoseOptions | undefined,
): number {
  const fromTier =
    options?.capacityReps !== undefined
      ? workingRepsFromCapacity(options.capacityReps, targetRir)
      : workingRepsForTier(standards, tier, targetRir);
  const useCaps = !options?.skipDoseCap;
  let working =
    useCaps && options?.provenBestFloor && memory.bestReps !== undefined
      ? Math.max(fromTier, memory.bestReps)
      : fromTier;
  if (useCaps) {
    working = capDose(working, exercise, tier);
  }
  return working;
}

export interface SkillDoseResult {
  dose: Dose;
  tier: SkillTier;
  applied: boolean;
  /** Set when the target comes from this session instead of the Library (#459). */
  basedOn?: LastSession;
}

/** The last session on a normal day; a light or deload day follows the Library (#459). */
function sessionToFollow(exercise: Exercise, memory: ExerciseMemory, options?: ApplySkillDoseOptions): LastSession | undefined {
  return options?.isEasyDay ? undefined : recentSession(exercise, memory, options?.now ?? new Date());
}

/**
 * Scale template dose toward the athlete’s tier standard, at no less than the
 * tier's RIR and never above its rep or hold cap (`doseCaps`), unless
 * `skipDoseCap` (easier-than-working-step path #373, cousin first-dose #429).
 * A rep move with a recent session continues from that session instead (#459).
 */
export function applySkillDose(
  dose: Dose,
  exercise: Exercise,
  memory: ExerciseMemory,
  options?: ApplySkillDoseOptions,
): SkillDoseResult {
  const tier = options?.forceTier ?? effectiveSkillTier(memory, exercise);
  const standards = standardsFor(exercise);
  if (!standards) {
    return { dose: { ...dose }, tier, applied: false };
  }
  const targetRir = rirForTier(dose.targetRir, tier);
  const basedOn = sessionToFollow(exercise, memory, options);
  const units = basedOn
    ? targetFromSession(basedOn, doseCap(exercise, effectiveSkillTier(memory, exercise, options?.now)))
    : workingRepsForDose(standards, tier, targetRir, exercise, memory, options);
  const working = exercise.prescription ? clampToPrescription(units, exercise.prescription) : units;
  return {
    dose: { ...dose, reps: working, targetRir },
    tier,
    applied: working !== dose.reps,
    ...(basedOn ? { basedOn } : {}),
  };
}

/** Sessions at the standard before a move is ready for its harder step. */
export const SESSIONS_AT_STANDARD_TO_ADVANCE = 2;

/**
 * Fast path onto the harder progression when performance already proves
 * readiness. The plan level is only a dose default, so it never counts (#443).
 */
export function shouldAdvanceProgression(
  exercise: Exercise,
  memory: ExerciseMemory,
): boolean {
  return Boolean(exercise.harderId) && meetsStandard(exercise, memory);
}

/**
 * Whether results, or a level the athlete set, show this move is mastered. A
 * guarded skill step follows its own sessions once it has any; before that, a
 * level set by hand says where to start (#447).
 */
export function meetsStandard(exercise: Exercise, memory: ExerciseMemory): boolean {
  if (!isGuarded(exercise.id)) {
    return showsMastery(exercise, memory);
  }
  return memory.rung ? isRungOwned(memory.rung) : showsMastery(exercise, { ...memory, inferred: undefined });
}

function showsMastery(exercise: Exercise, memory: ExerciseMemory): boolean {
  return memory.sessionsAtStandard >= SESSIONS_AT_STANDARD_TO_ADVANCE || hasMasteryResult(exercise, memory);
}

/**
 * Reps rise first, then the move (#459): the level's cap must be reached in two
 * recent sessions in a row (#462). An old result does not replace them; a level
 * the athlete set by hand does, until there is a recent session (#464). Holds
 * and guarded steps follow their own rules.
 */
export function hasRepsToGain(exercise: Exercise, memory: ExerciseMemory, now: Date = new Date()): boolean {
  if (!followsLastSession(exercise)) {
    return false;
  }
  const last = recentSession(exercise, memory, now);
  return last
    ? !reachedCapTwice(exercise, last, effectiveSkillTier(memory, exercise, now))
    : !isMasteryTier(memory.declaredTier);
}

function isMasteryTier(tier: SkillTier | undefined): boolean {
  return tier === "advanced" || tier === "elite";
}

function hasMasteryResult(exercise: Exercise, memory: ExerciseMemory): boolean {
  const tier = effectiveSkillTier({ ...memory, planTier: undefined }, exercise);
  if (isMasteryTier(tier)) {
    return true;
  }
  const standards = standardsFor(exercise);
  if (!standards || memory.bestReps === undefined) {
    return false;
  }
  if (memory.bestReps >= standards.advanced) {
    return true;
  }
  if (
    memory.bestReps >= standards.intermediate &&
    memory.sessionsAtStandard >= 1
  ) {
    return true;
  }
  return false;
}
