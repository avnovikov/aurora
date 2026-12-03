import type { SessionTemplate } from "../domain/program";

/** Legacy area goals have a generated lead slot; seed defaults alone aren't goals. */
export function explicitBlockTarget(day: SessionTemplate): string | undefined {
  if (!day.block) {
    return undefined;
  }
  if (day.block.targetExerciseId) {
    return day.block.targetExerciseId;
  }
  if (day.kind === "skill" || day.slots.some((slot) => slot.id === `${day.id}_lead`)) {
    return day.targetExerciseIds[0];
  }
  return undefined;
}
