import type { SessionTemplate, TemplateSlot } from "../domain/program";
import { explicitBlockTarget } from "./blockTarget";
import { generateBlock, isBlockKind } from "./generateBlock";
import type { StepContext } from "./ladderSteps";

type LegacySlotPolicy = "preserve" | "reset";

function preserveSlot(slot: TemplateSlot, legacy: LegacySlotPolicy): boolean {
  if (slot.pinned) {
    return false;
  }
  return slot.generatedExerciseId === undefined
    ? legacy === "preserve"
    : slot.generatedExerciseId !== slot.exerciseId;
}

function rebuildSlots(day: SessionTemplate, replacement: SessionTemplate, legacy: LegacySlotPolicy): TemplateSlot[] {
  const saved = new Map(day.slots.filter((slot) => preserveSlot(slot, legacy)).map((slot) => [slot.id, slot]));
  const slots = replacement.slots.map((slot) => {
    const id = `${day.id}${slot.id.slice(replacement.id.length)}`;
    const existing = saved.get(id);
    saved.delete(id);
    return existing ?? { ...slot, id };
  });
  return [...slots.filter((slot) => !slot.pinned), ...saved.values(), ...slots.filter((slot) => slot.pinned)];
}

/** Refresh the queued letters in place; neither add missing days nor move other days. */
export function rebuildQueuedBlockDays(
  days: readonly SessionTemplate[],
  context: StepContext,
  legacy: LegacySlotPolicy = "preserve",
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
      slots: rebuildSlots(day, replacement, legacy),
    };
  });
}
