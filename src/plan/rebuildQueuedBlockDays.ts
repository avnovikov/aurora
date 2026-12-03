import type { SessionTemplate } from "../domain/program";
import { explicitBlockTarget } from "./blockTarget";
import { generateBlock, isBlockKind } from "./generateBlock";
import type { StepContext } from "./ladderSteps";

/** Refresh the queued letters in place; neither add missing days nor move other days. */
export function rebuildQueuedBlockDays(
  days: readonly SessionTemplate[],
  context: StepContext,
): SessionTemplate[] {
  const rebuilt = new Map<string, SessionTemplate[]>();
  return days.map((day) => {
    if (!day.block || !isBlockKind(day.kind)) {
      return day;
    }
    let blockDays = rebuilt.get(day.block.id);
    if (!blockDays) {
      blockDays = generateBlock({ kind: day.kind, target: explicitBlockTarget(day), context });
      rebuilt.set(day.block.id, blockDays);
    }
    const replacement = blockDays.find((candidate) => candidate.block?.letter === day.block?.letter);
    if (!replacement?.block) {
      throw new Error(`Could not rebuild ${day.id}: missing block letter ${day.block.letter}`);
    }
    return {
      ...replacement,
      id: day.id,
      block: { ...replacement.block, id: day.block.id },
      slots: replacement.slots.map((slot) => ({
        ...slot,
        id: `${day.id}${slot.id.slice(replacement.id.length)}`,
      })),
    };
  });
}
