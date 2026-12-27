import type { JointId } from "../domain/program";
import { displayExerciseName } from "../library/displayName";
import type { PlannedSession } from "../rules/planSession";
import { JOINT_LABEL } from "../settings/jointHistory";
import { escapeHtml } from "../library/present";

function jointName(joint: string): string {
  return (JOINT_LABEL[joint as JointId] ?? joint).toLowerCase();
}

/** Which moves a sore joint took out today, and why; empty when none (#446). */
export function leftOutHtml(planned: PlannedSession): string {
  const items = planned.leftOut ?? [];
  if (items.length === 0) {
    return "";
  }
  const names = items.map((item) => displayExerciseName(item.exerciseName)).join(", ");
  const joints = [...new Set(items.flatMap((item) => item.joints))].map(jointName).join(" and ");
  const load = items.length === 1 ? "It loads" : "They load";
  const note = `Left out today: ${names}. ${load} your sore ${joints}, and no other move suits.`;
  return `<p class="tagline" data-left-out>${escapeHtml(note)}</p>`;
}
