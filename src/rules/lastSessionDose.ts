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

/** A rep move outside the guarded skill steps: its sessions set the next target. */
export function followsLastSession(exercise: Exercise): boolean {
  return !isGuarded(exercise.id) && resolveExerciseTiming(exercise).effort === "reps";
}

/** The last session, while it still says what the athlete can do now. */
export function recentSession(exercise: Exercise, memory: ExerciseMemory, now: Date): LastSession | undefined {
  const { last } = memory;
  return last && followsLastSession(exercise) && ageInDays(last.at, now) <= RETEST_AFTER_DAYS ? last : undefined;
}

/**
 * The same reps for every set. When the plan was met, the average + 1 rounded
 * to a whole rep, up to the level's cap (#462); otherwise as much as last time.
 * Never less than last time, even above the cap.
 */
export function targetFromSession({ reps, metPlan }: LastSession, cap: number): number {
  const mean = reps.reduce((sum, set) => sum + set, 0) / reps.length;
  const repeat = Math.ceil(mean);
  return metPlan ? Math.max(repeat, Math.min(Math.round(mean + 1), cap)) : repeat;
}

/**
 * Every set reached the level's cap in two sessions in a row, so a harder move
 * may start (#462). ACSM 2009 (Ratamess, MSSE 41:687) advises the same count
 * before adding load.
 */
export function reachedCapTwice(exercise: Exercise, last: LastSession, tier: SkillTier): boolean {
  const cap = doseCap(exercise, tier);
  const isAtCap = (reps: readonly number[]): boolean => reps.every((set) => set >= cap);
  return last.metPlan && last.before !== undefined && isAtCap(last.reps) && isAtCap(last.before);
}

/** The record of a new session, which also remembers the one before it, unless a long break lies between them. */
export function sessionAfter(earlier: LastSession | undefined, session: Omit<LastSession, "before">): LastSession {
  const follows = earlier?.metPlan === true && ageInDays(earlier.at, new Date(session.at)) <= RETEST_AFTER_DAYS;
  return follows ? { ...session, before: earlier.reps } : { ...session };
}

export function lastSessionNote({ reps }: LastSession): string {
  return `last time ${reps.join(" / ")}`;
}
