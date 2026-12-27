import { guardedNeighbours } from "../data/guardedRungs";
import type { Exercise, ExerciseMemory, RungProgress } from "../domain/types";
import { type Plateau, plateauOf } from "./rungPlateau";
import { daysLeft, GOOD_SESSIONS_TO_MOVE, MIN_DAYS_ON_RUNG } from "./rungProgress";

/** What the athlete reads about a guarded skill step (#447). */

function counted(count: number, one: string, many: string): string[] {
  if (count <= 0) {
    return [];
  }
  return [`${count} ${count === 1 ? one : many}`];
}

/** What is still missing before the next step, in words; empty when nothing is. */
export function gateLeft(rung: RungProgress | undefined, now: Date = new Date()): string {
  if (!rung) {
    return `${GOOD_SESSIONS_TO_MOVE} good sessions and at least ${MIN_DAYS_ON_RUNG / 7} weeks`;
  }
  const sessions = Math.max(Math.min(rung.poor, 1), GOOD_SESSIONS_TO_MOVE - rung.proven);
  return [
    ...counted(sessions, "good session", "good sessions"),
    ...counted(Math.ceil(daysLeft(rung, now) / 7), "more week on this step", "more weeks on this step"),
  ].join(" and ");
}

const PLATEAU_NOTES: Record<Plateau, string> = {
  recover: "No progress on this step for some weeks. Turn on a deload week in Settings, then test your best clean set.",
  step_back: "Still no progress and the best set is short. The next session goes back one step.",
  assist: "Still no progress. Stay on this step and put your effort into the supporting moves of the day.",
  hold: "Still no progress. Stay on this step and build the ordinary strength moves first; extra sets here will not help.",
};

/** What the athlete should know about this step today; undefined when all goes to plan. */
export function rungNote(
  exercise: Exercise,
  memories: Readonly<Record<string, ExerciseMemory>>,
  exerciseOf: (id: string) => Exercise | undefined,
  now: Date = new Date(),
): string | undefined {
  const memory = memories[exercise.id];
  const nextId = guardedNeighbours(exercise.id).nextIds.find((id) => memories[id]?.rung?.steppedBack);
  if (nextId) {
    return `Back on this step because ${exerciseOf(nextId)?.name ?? "the next one"} was too hard. It returns after three weeks or more, once this one is solid again.`;
  }
  const plateau = memory && plateauOf(exercise, memory, now);
  return plateau && PLATEAU_NOTES[plateau];
}
