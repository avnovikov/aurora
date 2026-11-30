import { templateToStarter } from "../data/seed";
import type { UserProfile } from "../domain/program";
import type { Readiness } from "../domain/types";
import { loadExcluded } from "../plan/exclusions";
import { loadPlanQueue, peekNextTemplate } from "../plan/queue";
import {
  loadScheduleOverride,
  saveScheduleOverride,
} from "../plan/scheduleOverride";
import {
  LIGHT_DAY_REASON_TODAY,
  lightenPlannedSession,
} from "../rules/lightenPlannedSession";
import { planSession, type PlannedSession } from "../rules/planSession";
import { loadHistory, loadMemories } from "../session/history";
import { loadDeloadActive } from "../settings/deload";
import type { CheckInStartChoice } from "./checkIn";

/**
 * Applies any Then-N override, plans the next template, and lightens when
 * the athlete chose Light day on Today.
 */
export function planTodaySession(
  readiness: Readiness,
  choice: CheckInStartChoice,
  profile: UserProfile,
): PlannedSession {
  if (choice.templateId) {
    saveScheduleOverride({ templateId: choice.templateId });
  }
  const template = peekNextTemplate(loadPlanQueue(), loadScheduleOverride());
  const planned = planSession(readiness, templateToStarter(template), loadMemories(), {
    history: loadHistory(),
    focus: template.focus,
    deloadActive: loadDeloadActive(),
    jointHistory: profile.jointHistory,
    equipment: profile.equipment,
    excluded: loadExcluded(),
  });
  return choice.light
    ? lightenPlannedSession(planned, LIGHT_DAY_REASON_TODAY)
    : planned;
}
