import { TEMPLATE_BY_ID } from "../data/seed";
import type { SessionTemplate } from "../domain/program";
import { AREA_KINDS, type AreaKind } from "./dayKinds";

/** Which seed lends an area's warm-up and default targets. */
export const SEED_BY_AREA: Record<AreaKind, string> = {
  upper: "tmpl_bars",
  lower: "tmpl_legs",
  core: "tmpl_abs",
  full: "tmpl_full",
};

function legacyAreaTarget(day: SessionTemplate): string | undefined {
  const area = AREA_KINDS.find((kind) => kind === day.kind);
  if (!area || day.targetExerciseIds.length !== 1) {
    return undefined;
  }
  const [target] = day.targetExerciseIds;
  const defaults = TEMPLATE_BY_ID[SEED_BY_AREA[area]]?.targetExerciseIds;
  const hasLead = day.slots.some((slot) => slot.id === `${day.id}_lead`);
  return hasLead || defaults?.length !== 1 || defaults[0] !== target ? target : undefined;
}

/** Legacy single targets differing from the seed are deliberate even without a lead. */
export function explicitBlockTarget(day: SessionTemplate): string | undefined {
  if (!day.block) {
    return undefined;
  }
  if (day.block.targetExerciseId) {
    return day.block.targetExerciseId;
  }
  return day.kind === "skill" ? day.targetExerciseIds[0] : legacyAreaTarget(day);
}
