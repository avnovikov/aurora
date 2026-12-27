import { isGuarded } from "../data/guardedRungs";
import { isAtLeastTier, standardsFor, workingRepsForTier } from "../domain/skillTier";
import type { Exercise, ExerciseMemory, RungProgress, SkillTier } from "../domain/types";
import { ageInDays } from "../progress/levelEvidence";
import { capDose, rirForTier } from "./doseCaps";

/**
 * When a skill step is really owned (#447, #451). Every number here is a
 * coaching convention or our own choice, not a measured limit; see
 * docs/superpowers/specs/2026-12-27-rushing-and-plateau-guards-design.md.
 */
export const GOOD_SESSIONS_TO_MOVE = 2;
/** Sommer: first strength gains take about six weeks. */
export const MIN_DAYS_ON_RUNG = 42;
/** The usual reps in reserve of a planned set; `rirForTier` raises it for lower levels. */
const USUAL_RIR = 2;

/** The Library's working dose for a level. */
export function doseAt(exercise: Exercise, level: SkillTier): number {
  const standards = standardsFor(exercise);
  return standards ? capDose(workingRepsForTier(standards, level, rirForTier(USUAL_RIR, level)), exercise, level) : 1;
}

/** A step without results yet. */
export function newRung(level: SkillTier, at: string): RungProgress {
  return { level, good: 0, proven: 0, poor: 0, sessions: 0, startedAt: at, lastAt: at, best: 0, bestAt: at };
}

/** A level set by hand is where to start; the sessions change it from there. A step that was too hard returns. */
export function restartedAtLevel(rung: RungProgress, level: SkillTier): RungProgress {
  return { ...rung, level, good: 0, poor: 0, steppedBack: undefined };
}

/** The athlete said they can already hold this step. */
export function isSetByHand(memory: ExerciseMemory | undefined): boolean {
  return memory?.declaredTier !== undefined && isAtLeastTier(memory.declaredTier, "intermediate");
}

/** Whole days still to spend on this step. */
export function daysLeft(rung: RungProgress, now: Date): number {
  return Math.max(0, Math.ceil(MIN_DAYS_ON_RUNG - ageInDays(rung.startedAt, now)));
}

/** Two good sessions at the intermediate dose or more, long enough on the step, and no fresh failure. */
export function isRungOwned(rung: RungProgress, now: Date = new Date()): boolean {
  return isGoodEnough(rung) && daysLeft(rung, now) === 0;
}

/** Owned but for the time on the step. */
function isGoodEnough(rung: RungProgress): boolean {
  return !rung.steppedBack && rung.poor === 0 && rung.proven >= GOOD_SESSIONS_TO_MOVE;
}

/** Good enough for short tries of the next step, but not yet long enough on this one (#451). */
export function mayTryNext(
  exerciseId: string,
  memory: ExerciseMemory | undefined,
  nextMemory: ExerciseMemory | undefined,
  now: Date = new Date(),
): boolean {
  const rung = memory?.rung;
  const wasTooHard = nextMemory?.rung?.steppedBack !== undefined;
  if (!isGuarded(exerciseId) || !rung || wasTooHard) {
    return false;
  }
  return isGoodEnough(rung) && daysLeft(rung, now) > 0;
}
