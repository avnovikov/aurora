import { EXERCISE_GRAPH } from "../data/exerciseGraph";
import type { EquipmentId, HistoryEntry, JointHistoryEntry, SessionTemplate } from "../domain/program";
import { resolveExerciseTiming } from "../domain/timing";
import type { ExerciseMemory, SkillTier } from "../domain/types";
import { displayExerciseName } from "../library/displayName";
import type { PlannedWorkItem } from "../rules/planSession";
import { planTemplateQueue, planTemplateSession } from "./planTemplateSession";
import { NEXT_STEP_PREFIX } from "./goalLabel";

/** Everything the planner reads besides the day itself and this morning's check-in. */
export interface AthleteState {
  memories: Record<string, ExerciseMemory>;
  history: readonly HistoryEntry[];
  jointHistory: readonly JointHistoryEntry[];
  equipment: readonly EquipmentId[];
  excluded: readonly string[];
  deloadActive: boolean;
  /** The plan's level for newly generated days; unset means "from my results". */
  level?: SkillTier;
}

export interface PreviewItem {
  slotId: string;
  label: string;
  /** The move the session would actually use (after level, joint, gear and exclusion rules). */
  exerciseId: string;
  name: string;
  /** "4 × 8" or "3 × 30 s". */
  dose: string;
  /** Why the planner changed the stored move, when it did, and what comes next on a goal path. */
  note?: string;
  /** One-sentence description from the Library, shown when the row is opened. */
  summary?: string;
  cautions: string[];
}

function doseLabel(item: PlannedWorkItem): string {
  const exercise = EXERCISE_GRAPH[item.exerciseId];
  const hold = exercise !== undefined && resolveExerciseTiming(exercise).effort === "hold";
  return `${item.dose.sets} × ${item.dose.reps}${hold ? " s" : ""}`;
}

const SWAP_RULES: ReadonlySet<string> = new Set([
  "joint_history",
  "equipment",
  "excluded",
  "advance",
  "stall_regress",
  "pain",
  "same_day_duplicate",
  "block_variety",
  "new_exercise",
]);

/** The parts of the planner's reason that say a move was changed (not its dose bookkeeping). */
const CHANGE_WORDS = /swapped|Advanced|Regressed|Same-day duplicate|Block variety|Never-logged/;

function reasonParts(item: PlannedWorkItem): string[] {
  return item.reason.split(" · ");
}

function isNextStep(part: string): boolean {
  return part.startsWith(NEXT_STEP_PREFIX);
}

function changeNote(item: PlannedWorkItem): string | undefined {
  if (!item.ruleIds.some((rule) => SWAP_RULES.has(rule))) {
    return undefined;
  }
  const parts = reasonParts(item).filter((part) => !isNextStep(part));
  const changes = parts.filter((part) => CHANGE_WORDS.test(part));
  return (changes.length > 0 ? changes : parts).join(" · ");
}

/** The goal slot's "Next: …" part: also how to skip ahead, so it belongs on the plan (#443). */
function nextStepNote(item: PlannedWorkItem): string | undefined {
  return reasonParts(item).find(isNextStep);
}

/**
 * What a day's session will contain: the planner's real output for a normal
 * morning (good sleep, no pain), not the stored defaults. `history` is what
 * the planner will have seen by then, newest first; its existing variety
 * rule (a same-zone day after another rotates away from yesterday's moves)
 * reads it.
 */
export function previewDay(
  template: SessionTemplate,
  state: AthleteState,
  history: readonly HistoryEntry[] = state.history,
): PreviewItem[] {
  return planTemplateSession({ template, athlete: state, history }).work.map(toPreviewItem);
}

function toPreviewItem(item: PlannedWorkItem): PreviewItem {
  return {
    slotId: item.slotId,
    label: displayExerciseName(item.label),
    exerciseId: item.exerciseId,
    name: displayExerciseName(item.exerciseName),
    dose: doseLabel(item),
    note: [changeNote(item), nextStepNote(item)].filter(Boolean).join(" · ") || undefined,
    summary: item.summary,
    cautions: item.cautions,
  };
}

/**
 * Previews for the whole queue, in order, each day seeing the days before it
 * as done. Nothing is generated or stored: it is the planner's own variety
 * rule applied to the sessions it will see, so three Legs days in a row show
 * the moves they will really get.
 */
export function previewQueue(templates: readonly SessionTemplate[], state: AthleteState): PreviewItem[][] {
  return planTemplateQueue(templates, state).map((session) => session.work.map(toPreviewItem));
}
