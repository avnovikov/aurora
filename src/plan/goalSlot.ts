import { isFurtherOnPath } from "../data/goalPaths";
import type { SessionTemplate, TemplateSlot } from "../domain/program";
import { explicitBlockTarget } from "./blockTarget";
import { currentRungs, pathForGoal } from "./goalRung";
import type { StepContext } from "./ladderSteps";

type SlotContext = Pick<StepContext, "memories" | "equipment" | "jointHistory" | "excluded">;

/** The path goal a slot works toward. Days saved before goal paths name it on the block only (#443). */
export function goalOfSlot(day: SessionTemplate, slot: TemplateSlot): string | undefined {
  const goalId = slot.goalId ?? (slot.id === `${day.id}_lead` ? explicitBlockTarget(day) : undefined);
  return goalId && pathForGoal(goalId) ? goalId : undefined;
}

/** A move the athlete put there, not the block builder. */
function isHandPicked(slot: TemplateSlot): boolean {
  const changed = slot.generatedExerciseId !== undefined && slot.generatedExerciseId !== slot.exerciseId;
  return changed || slot.goalStep === "below";
}

function atCurrentStep(day: SessionTemplate, slot: TemplateSlot, ctx: SlotContext): TemplateSlot {
  const goalId = goalOfSlot(day, slot);
  if (!goalId || isHandPicked(slot)) {
    return slot;
  }
  const rungs = currentRungs(goalId, ctx).map(({ exerciseId }) => exerciseId);
  const isAhead = rungs.length > 0 && rungs.every((rung) => isFurtherOnPath(slot.exerciseId, rung));
  return isAhead ? { ...slot, goalId, exerciseId: rungs[0]! } : slot;
}

/** A saved day whose goal slot is ahead of the athlete gets their current step instead (#443). */
export function withReachableGoal(day: SessionTemplate, ctx: SlotContext): SessionTemplate {
  return { ...day, slots: day.slots.map((slot) => atCurrentStep(day, slot, ctx)) };
}
