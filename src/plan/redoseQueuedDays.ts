import { EXERCISE_GRAPH } from "../data/exerciseGraph";
import type { SeedExercise } from "../data/seed";
import type {
  EquipmentId,
  JointHistoryEntry,
  SessionTemplate,
  TemplateSlot,
} from "../domain/program";
import type { Dose, ExerciseMemory, SkillTier } from "../domain/types";
import {
  applySkillDoseForContext,
  stepContextFromResolve,
} from "../rules/easierStepDose";
import { loadMemories } from "../session/history";
import { loadExcluded } from "./exclusions";
import { memoryAtLevel } from "./levelDeclare";
import { listPlanDays, savePlanDays } from "./planDays";
import { loadPlanLevel, planLevelTier } from "./planLevel";
import { loadPlanQueue } from "./queue";
import { loadProfile } from "../settings/profile";

export interface RedoseChange {
  dayId: string;
  dayName: string;
  exerciseId: string;
  beforeReps: number;
  afterReps: number;
}

/** Athlete filters so working-step matches plan/generate (#373). */
export interface RedoseAthleteFilters {
  equipment?: readonly EquipmentId[];
  excluded?: readonly string[];
  jointHistory?: readonly JointHistoryEntry[];
}

export interface RedoseQueuedDaysInput extends RedoseAthleteFilters {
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
 * Uses skill dose (with easier-step when below working step, #373) and a
 * proven-best floor; never lowers planned reps.
 */
export function redoseQueuedDays(input: RedoseQueuedDaysInput): RedoseQueuedDaysResult {
  const graph = input.graph ?? EXERCISE_GRAPH;
  const now = input.now ?? new Date();
  const filters: RedoseAthleteFilters = {
    equipment: input.equipment,
    excluded: input.excluded,
    jointHistory: input.jointHistory,
  };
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
      const raised = raiseSlotDose({
        slot,
        memories: input.memories,
        graph,
        planLevel: input.planLevel,
        now,
        filters,
      });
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
  const profile = loadProfile();
  const daysById = Object.fromEntries(listPlanDays().map((day) => [day.id, day]));
  const result = redoseQueuedDays({
    queueItems: queue.items,
    daysById,
    memories,
    planLevel,
    equipment: profile.equipment,
    excluded: loadExcluded(),
    jointHistory: profile.jointHistory,
    now,
  });
  if (result.days.length > 0) {
    savePlanDays(result.days);
  }
  return result.changes;
}

type RaiseSlotDoseOptions = {
  slot: TemplateSlot;
  memories: Readonly<Record<string, ExerciseMemory>>;
  graph: Readonly<Record<string, SeedExercise>>;
  planLevel: SkillTier | undefined;
  now: Date;
  filters: RedoseAthleteFilters;
};

function raiseSlotDose(
  options: RaiseSlotDoseOptions,
): { beforeReps: number; afterReps: number } | null {
  const { slot, memories, graph, planLevel, now, filters } = options;
  if (slot.pinned) {
    return null;
  }
  const exercise = graph[slot.exerciseId];
  if (!exercise?.standards) {
    return null;
  }
  const memory = memoryAtLevel(memories[slot.exerciseId], exercise, planLevel, now);
  const before = slot.dose;
  const next = applySkillDoseForContext(
    before,
    exercise,
    memory,
    stepContextFromResolve({
      memories,
      memory,
      exercise,
      planLevel,
      equipment: filters.equipment,
      excluded: filters.excluded,
      jointHistory: filters.jointHistory,
    }),
    { provenBestFloor: true, now },
  ).dose;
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
