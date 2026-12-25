import { sessionAgeWeight } from "../body/aggregate";
import { inferTierFromBest, standardsFor } from "../domain/skillTier";
import type { Exercise, ExerciseMemory, SkillTier } from "../domain/types";
import { ageInDays, maxOf, testedTier } from "../progress/levelEvidence";
import { PROFILE_VOTE_MIN_WEIGHT } from "../progress/profileVotes";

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
