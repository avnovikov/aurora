import type { UserProfile } from "../domain/program";
import type { Readiness } from "../domain/types";
import { planTemplateQueue, planTemplateSession } from "../plan/planTemplateSession";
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
  const athlete = { ...loadAthleteState(), jointHistory: profile.jointHistory, equipment: profile.equipment };
  const planned = template.block?.letter === "C" && queue.items.length
    ? planTemplateQueue([
        template,
        ...peekUpcoming(queue, queue.items.length).filter((day) => day.id !== template.id),
      ], athlete, readiness)[0]!
    : planTemplateSession({ template, athlete, readiness });
  return choice.light
    ? lightenPlannedSession(planned, LIGHT_DAY_REASON_TODAY)
    : planned;
}
