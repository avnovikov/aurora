import { requireExercise } from "../data/exerciseGraph";
import type { ExerciseMemory } from "../domain/types";
import { hasTrainingSignal } from "../progress/chainMap";
import { isGuarded } from "../data/guardedRungs";
import { gateLeft } from "../rules/rungGuard";
import { SESSIONS_AT_STANDARD_TO_ADVANCE } from "../rules/skillDose";

/** The main slot's label: the goal itself, or what the slot is working toward (#443). */
export function goalSlotLabel(goalId: string, exerciseId: string): string {
  const { name } = requireExercise(goalId);
  return exerciseId === goalId ? name : `Toward ${name}`;
}

/** Starts the note that names the next step on a goal path. */
export const NEXT_STEP_PREFIX = "Next: ";

/** What comes after this step, and how to say you are already past it. */
export function goalStepNote(exerciseId: string, nextId: string | undefined, memory: ExerciseMemory | undefined): string | undefined {
  if (!nextId) {
    return undefined;
  }
  const left = isGuarded(exerciseId) ? gateLeft(memory?.rung) : `${SESSIONS_AT_STANDARD_TO_ADVANCE} sessions at target`;
  const name = `${NEXT_STEP_PREFIX}${requireExercise(nextId).name}`;
  const next = left ? `${name}, after ${left}` : name;
  return hasTrainingSignal(memory) ? next : `${next}. Already past this? Set your level on it in the Library`;
}
