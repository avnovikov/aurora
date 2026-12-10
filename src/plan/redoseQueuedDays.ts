import { EXERCISE_GRAPH } from "../data/exerciseGraph";
import type { SeedExercise } from "../data/seed";
import type { SessionTemplate, TemplateSlot } from "../domain/program";
import type { Dose, ExerciseMemory, SkillTier } from "../domain/types";
import { applySkillDose } from "../rules/skillDose";
import { loadMemories } from "../session/history";
import { memoryAtLevel } from "./levelDeclare";
import { listPlanDays, savePlanDays } from "./planDays";
import { loadPlanLevel, planLevelTier } from "./planLevel";
import { loadPlanQueue } from "./queue";

export interface RedoseChange {
  dayId: string;
  dayName: string;
  exerciseId: string;
  beforeReps: number;
  afterReps: number;
}

export interface RedoseQueuedDaysInput {
  queueItems: readonly string[];
  /** Generated days that can be persisted (id → day). */
  daysById: Readonly<Record<string, SessionTemplate>>;
  memories: Readonly<Record<string, ExerciseMemory>>;
  /** Plan level as dose default; omit to skip planTier injection. */
  planLevel?: SkillTier;
  graph?: Readonly<Record<string, SeedExercise>>;
  now?: Date;
}

export interface RedoseQueuedDaysResult {
  /** Only days that changed (deep-cloned with new doses). */
  days: SessionTemplate[];
  changes: RedoseChange[];
}

/**
 * Raise-only re-dose of non-pinned work slots on queued generated days (#367).
 * Uses `applySkillDose` with proven-best floor; never lowers planned reps.
 */
export function redoseQueuedDays(input: RedoseQueuedDaysInput): RedoseQueuedDaysResult {
  const graph = input.graph ?? EXERCISE_GRAPH;
  const now = input.now ?? new Date();
  const changes: RedoseChange[] = [];
  const updated: SessionTemplate[] = [];

  for (const dayId of input.queueItems) {
    const original = input.daysById[dayId];
    if (!original) {
      continue;
    }
    const day = structuredClone(original);
    let dayChanged = false;
    for (const slot of day.slots) {
      const raised = raiseSlotDose(slot, input.memories, graph, input.planLevel, now);
      if (!raised) {
        continue;
      }
      dayChanged = true;
      changes.push({
        dayId: day.id,
        dayName: day.name,
        exerciseId: slot.exerciseId,
        beforeReps: raised.beforeReps,
        afterReps: raised.afterReps,
      });
    }
    if (dayChanged) {
      updated.push(day);
    }
  }

  return { days: updated, changes };
}

/**
 * Load stores, raise-only re-dose the queue, persist when anything changed.
 * Call after session completion (post-replenish) and when Plan opens.
 */
export function applyRaiseOnlyRedoseFromStores(now: Date = new Date()): RedoseChange[] {
  const queue = loadPlanQueue();
  const memories = loadMemories(now);
  const planLevel = planLevelTier(loadPlanLevel());
  const daysById = Object.fromEntries(listPlanDays().map((day) => [day.id, day]));
  const result = redoseQueuedDays({
    queueItems: queue.items,
    daysById,
    memories,
    planLevel,
    now,
  });
  if (result.days.length > 0) {
    savePlanDays(result.days);
  }
  return result.changes;
}

function raiseSlotDose(
  slot: TemplateSlot,
  memories: Readonly<Record<string, ExerciseMemory>>,
  graph: Readonly<Record<string, SeedExercise>>,
  planLevel: SkillTier | undefined,
  now: Date,
): { beforeReps: number; afterReps: number } | null {
  if (slot.pinned) {
    return null;
  }
  const exercise = graph[slot.exerciseId];
  if (!exercise?.standards) {
    return null;
  }
  const memory = memoryAtLevel(memories[slot.exerciseId], exercise, planLevel, now);
  const before = slot.dose;
  const next = applySkillDose(before, exercise, memory, { provenBestFloor: true }).dose;
  if (!isRepRaise(before, next)) {
    return null;
  }
  slot.dose = { ...before, reps: next.reps, targetRir: next.targetRir };
  return { beforeReps: before.reps, afterReps: next.reps };
}

/** Raise-only: more prescribed reps. Never treat a lower count as an update. */
function isRepRaise(before: Dose, next: Dose): boolean {
  return next.reps > before.reps;
}
