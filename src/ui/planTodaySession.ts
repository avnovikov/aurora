import type { UserProfile } from "../domain/program";
import type { Readiness } from "../domain/types";
import { planTemplateSession } from "../plan/planTemplateSession";
import { loadPlanQueue, peekNextTemplate, peekUpcoming } from "../plan/queue";
import {
  loadScheduleOverride,
  saveScheduleOverride,
} from "../plan/scheduleOverride";
import {
  LIGHT_DAY_REASON_TODAY,
  lightenPlannedSession,
} from "../rules/lightenPlannedSession";
import type { PlannedSession } from "../rules/planSession";
import { loadAthleteState } from "./athleteState";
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
  const queue = loadPlanQueue();
  const template = peekNextTemplate(queue, loadScheduleOverride());
  const planned = planTemplateSession({
    template,
    readiness,
    queue: template.block?.letter === "C" && queue.items.length ? peekUpcoming(queue, queue.items.length) : [],
    athlete: { ...loadAthleteState(), jointHistory: profile.jointHistory, equipment: profile.equipment },
  });
  return choice.light
    ? lightenPlannedSession(planned, LIGHT_DAY_REASON_TODAY)
    : planned;
}
