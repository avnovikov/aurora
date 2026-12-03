import { templateToStarter } from "../data/seed";
import type { HistoryEntry, SessionTemplate } from "../domain/program";
import type { Readiness } from "../domain/types";
import { planSession, type PlannedSession } from "../rules/planSession";
import { explicitBlockTarget } from "./blockTarget";
import type { AthleteState } from "./dayPreview";
import { familyOf } from "./ladderSteps";

const NORMAL_MORNING: Readiness = { painJoints: [], sleepQuality: "good" };

function sessionOptions(template: SessionTemplate, athlete: AthleteState, history: readonly HistoryEntry[]) {
  return {
    focus: template.focus,
    history,
    deloadActive: athlete.deloadActive,
    jointHistory: athlete.jointHistory,
    equipment: athlete.equipment,
    excluded: athlete.excluded,
  };
}

function siblingWork(
  template: SessionTemplate,
  queue: readonly SessionTemplate[],
  athlete: AthleteState,
): Set<string> {
  const ids = new Set<string>();
  for (const day of queue) {
    if (!day.block || day.block.id !== template.block?.id || day.block.letter === "C") {
      continue;
    }
    const work = planSession(NORMAL_MORNING, templateToStarter(day), athlete.memories,
      sessionOptions(day, athlete, athlete.history)).work;
    const pinned = new Set(day.slots.filter((slot) => slot.pinned).map((slot) => slot.id));
    for (const item of work) {
      if (!pinned.has(item.slotId)) {
        ids.add(item.exerciseId);
      }
    }
  }
  return ids;
}

/** Shared by Plan preview and Today start so both check resolved A/B exercises. */
export function planTemplateSession(input: {
  template: SessionTemplate;
  athlete: AthleteState;
  queue?: readonly SessionTemplate[];
  readiness?: Readiness;
  history?: readonly HistoryEntry[];
}): PlannedSession {
  const { template, athlete, queue = [], readiness = NORMAL_MORNING, history = athlete.history } = input;
  const target = explicitBlockTarget(template);
  const blockVariety = template.block?.letter === "C"
    ? { avoid: siblingWork(template, queue, athlete), goalFamily: target ? familyOf(target) : undefined }
    : undefined;
  return planSession(readiness, templateToStarter(template), athlete.memories, {
    ...sessionOptions(template, athlete, history),
    blockVariety,
  });
}
