import { requireExercise } from "../data/exerciseGraph";

/** The main slot's label: the goal itself, or what the slot is working toward (#443). */
export function goalSlotLabel(goalId: string, exerciseId: string): string {
  const { name } = requireExercise(goalId);
  return exerciseId === goalId ? name : `Toward ${name}`;
}
