import { isGuarded } from "../data/guardedRungs";
import { resolveExerciseTiming } from "../domain/timing";
import type { Exercise, ExerciseMemory, LastSession, SkillTier } from "../domain/types";
import { ageInDays, RETEST_AFTER_DAYS } from "../progress/levelEvidence";
import { doseCap } from "./doseCaps";

/**
 * The next target of a rep move comes from its last normal session (#459).
 * Adding a rep at a time is coaching convention, not a measured optimum. Holds
 * and guarded skill steps keep their own rules.
 */

/** The last session, while it still says what the athlete can do now. */
export function recentSession(exercise: Exercise, memory: ExerciseMemory, now: Date): LastSession | undefined {
  const { last } = memory;
  const followsLastSession = !isGuarded(exercise.id) && resolveExerciseTiming(exercise).effort === "reps";
  return last && followsLastSession && ageInDays(last.at, now) <= RETEST_AFTER_DAYS ? last : undefined;
}

/**
 * The same reps for every set. When the plan was met, the smallest target that
 * adds up to more than last time, up to the level's cap; otherwise as much as
 * last time. Never less than last time, even above the cap.
 */
export function targetFromSession({ reps, metPlan }: LastSession, cap: number): number {
  const mean = reps.reduce((sum, set) => sum + set, 0) / reps.length;
  const repeat = Math.ceil(mean);
  return metPlan ? Math.max(repeat, Math.min(Math.floor(mean) + 1, cap)) : repeat;
}

/** Every set reached the level's cap, so more reps no longer help: time for a harder move. */
export function reachedCap(exercise: Exercise, last: LastSession, tier: SkillTier): boolean {
  const cap = doseCap(exercise, tier);
  return last.reps.every((set) => set >= cap);
}

export function lastSessionNote({ reps }: LastSession): string {
  return `last time ${reps.join(" / ")}`;
}
