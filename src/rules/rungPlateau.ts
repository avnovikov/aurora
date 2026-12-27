import { guardedNeighbours } from "../data/guardedRungs";
import { isAtLeastTier, standardsFor } from "../domain/skillTier";
import type { Exercise, ExerciseMemory, RungProgress } from "../domain/types";
import { ageInDays } from "../progress/levelEvidence";
import { GOOD_SESSIONS_TO_MOVE } from "./rungProgress";

const PLATEAU_DAYS = 56;
const PLATEAU_SESSIONS = 16;
const PLATEAU_NO_BEST_DAYS = 28;
/** Time to recover and retest before the plateau's next step. */
const PLATEAU_RECOVER_DAYS = 28;

export type Plateau = "recover" | "step_back" | "assist" | "hold";

/**
 * Stuck: eight weeks and sixteen sessions on a step without owning it, and no
 * better set for four weeks. First recover and retest; four weeks later, step
 * back from a very short best, else rely on assistance work. Never harder.
 */
export function plateauOf(exercise: Exercise, memory: ExerciseMemory, now: Date = new Date()): Plateau | undefined {
  const { rung } = memory;
  if (!rung || !canPlateau(rung)) {
    return undefined;
  }
  const days = daysStuck(rung, now);
  if (days < 0) {
    return undefined;
  }
  if (days < PLATEAU_RECOVER_DAYS) {
    return "recover";
  }
  if (hasShortBest(exercise, rung) && guardedNeighbours(exercise.id).previousId) {
    return "step_back";
  }
  return isAtLeastTier(rung.level, "intermediate") ? "assist" : "hold";
}

/** Under the Library's beginner standard. */
function hasShortBest(exercise: Exercise, rung: RungProgress): boolean {
  const standards = standardsFor(exercise);
  return standards !== null && rung.best < standards.beginner;
}

function canPlateau(rung: RungProgress): boolean {
  return !rung.steppedBack && rung.sessions >= PLATEAU_SESSIONS && rung.proven < GOOD_SESSIONS_TO_MOVE;
}

/** Days since the step counted as a plateau; negative before that. */
function daysStuck(rung: RungProgress, now: Date): number {
  return Math.min(ageInDays(rung.startedAt, now) - PLATEAU_DAYS, ageInDays(rung.bestAt, now) - PLATEAU_NO_BEST_DAYS);
}
