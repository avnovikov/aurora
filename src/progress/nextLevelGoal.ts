import { isGuarded } from "../data/guardedRungs";
import { SKILL_TIERS, standardsFor } from "../domain/skillTier";
import { resolveExerciseTiming } from "../domain/timing";
import type { Exercise, SkillTier } from "../domain/types";

export interface NextLevelGoal {
  tier: SkillTier;
  /** Reps in one clean set that reach the level. */
  reps: number;
}

/**
 * The first level the athlete's best set has not reached yet (#462). A goal to
 * look at, never a target: the gaps between levels are uneven. Holds and
 * guarded skill steps follow their own path.
 */
export function nextLevelGoal(exercise: Exercise, bestReps: number): NextLevelGoal | undefined {
  const standards = standardsFor(exercise);
  if (!standards || isGuarded(exercise.id) || resolveExerciseTiming(exercise).effort === "hold") {
    return undefined;
  }
  const tier = SKILL_TIERS.find((level) => standards[level] > bestReps);
  return tier && { tier, reps: standards[tier] };
}
