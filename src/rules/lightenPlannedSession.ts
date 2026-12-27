import { applyLightDayDose } from "./lightDay";
import { withoutTry } from "./nextStepTry";
import type { PlannedSession, PlannedWorkItem } from "./planSession";

const LIGHT_DAY_RULE_ID = "light_day";
/** Default reason when lightening after the warm-up pulse confirm. */
export const LIGHT_DAY_REASON_WARMUP = "light day after warmup pulse";
/** Reason when the athlete starts from Today's Light day button. */
export const LIGHT_DAY_REASON_TODAY = "light day from Today";

/**
 * Same moves, light-day doses. Used when the athlete accepts the end-of-warmup
 * "keep it light" confirm, or starts from Today's Light day button.
 */
export function lightenPlannedSession(
  planned: PlannedSession,
  reasonSuffix = LIGHT_DAY_REASON_WARMUP,
): PlannedSession {
  if (planned.lightDay) {
    return planned;
  }
  return {
    ...planned,
    lightDay: true,
    work: planned.work.map((item) => lightenWorkItem(item, reasonSuffix)),
  };
}

function lightenWorkItem(item: PlannedWorkItem, reasonSuffix: string): PlannedWorkItem {
  const alreadyLight = item.ruleIds.includes(LIGHT_DAY_RULE_ID);
  return {
    ...item,
    dose: applyLightDayDose(item.dose),
    cautions: withoutTry(item.cautions),
    ruleIds: alreadyLight ? item.ruleIds : [...item.ruleIds, LIGHT_DAY_RULE_ID],
    reason: alreadyLight ? item.reason : `${item.reason}; ${reasonSuffix}`,
  };
}
