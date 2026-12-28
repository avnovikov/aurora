import { templateToStarter } from "../data/seed";
import type { SessionTemplate } from "../domain/program";
import type { Readiness } from "../domain/types";
import { planSession, type PlannedSession } from "../rules/planSession";
import type { AthleteState } from "./dayPreview";
import { withReachableGoal } from "./goalSlot";

const NORMAL_MORNING: Readiness = { painJoints: [], sleepQuality: "good" };

export function planTemplateSession(input: {
  template: SessionTemplate;
  athlete: AthleteState;
  readiness?: Readiness;
}): PlannedSession {
  const { template, athlete, readiness = NORMAL_MORNING } = input;
  return planSession(readiness, templateToStarter(withReachableGoal(template, athlete)), athlete.memories, {
    deloadActive: athlete.deloadActive,
    jointHistory: athlete.jointHistory,
    equipment: athlete.equipment,
    excluded: athlete.excluded,
    planLevel: athlete.level,
  });
}
