import { EXERCISE_GRAPH, PLANNABLE_EXERCISES, sourceRank } from "../data/exerciseGraph";
import type { SeedExercise, SeedSlot } from "../data/seed";
import type { EquipmentId, JointHistoryEntry } from "../domain/program";
import { tierIndex } from "../domain/skillTier";
import type { ExerciseMemory, Pattern, Readiness, RuleId } from "../domain/types";
import { familyOf } from "../plan/ladderSteps";
import { hasTrainingSignal } from "../progress/chainMap";
import { isUsableByAthlete } from "../safety/suitableExercise";

export interface NeverLoggedContext {
  memories: Record<string, ExerciseMemory>;
  jointHistory: readonly JointHistoryEntry[];
  equipment?: readonly EquipmentId[];
  excluded: readonly string[];
  readiness: Readiness;
}

/** Work row fields the never-logged swap needs. */
export interface NeverLoggedWorkItem {
  slotId: string;
  exerciseId: string;
  ruleIds: RuleId[];
  reason: string;
}

export type PlanNeverLoggedSlot<T extends NeverLoggedWorkItem> = (
  slot: SeedSlot,
  exerciseId: string,
  reason: string,
) => T;

/** True when memory shows a log or a declared/training signal for this move. */
export function hasWorkTrainingLog(memory: ExerciseMemory | undefined): boolean {
  return hasTrainingSignal(memory) || memory?.bestReps !== undefined;
}

export function workPlanHasNeverLoggedMove(
  exerciseIds: readonly string[],
  memories: Record<string, ExerciseMemory>,
): boolean {
  return exerciseIds.some((id) => !hasWorkTrainingLog(memories[id]));
}

/**
 * If every planned work move already has a training log, swap one unpinned
 * slot to a never-logged move. Keep the original plan when none is safe.
 */
export function ensureNeverLoggedWorkMove<T extends NeverLoggedWorkItem>(
  slots: readonly SeedSlot[],
  work: readonly T[],
  context: NeverLoggedContext,
  planSlot: PlanNeverLoggedSlot<T>,
): T[] {
  if (workPlanHasNeverLoggedMove(work.map((item) => item.exerciseId), context.memories)) {
    return [...work];
  }
  for (let index = work.length - 1; index >= 0; index -= 1) {
    const swapped = swapSlotToNeverLogged(slots, work, index, context, planSlot);
    if (swapped) {
      return swapped;
    }
  }
  return [...work];
}

function swapSlotToNeverLogged<T extends NeverLoggedWorkItem>(
  slots: readonly SeedSlot[],
  work: readonly T[],
  index: number,
  context: NeverLoggedContext,
  planSlot: PlanNeverLoggedSlot<T>,
): T[] | null {
  const item = work[index]!;
  const slot = slots.find((entry) => entry.id === item.slotId);
  if (!slot || slot.pinned || slot.allowConsecutiveRepeat) {
    return null;
  }
  const usedToday = usedExerciseIdsExcept(work, index);
  const candidates = neverLoggedAlternates(slot, item.exerciseId, usedToday, context);
  for (const candidate of candidates) {
    const planned = planSlot(slot, candidate.id, `Never-logged · ${candidate.name}`);
    if (acceptNeverLoggedSwap(planned, item, usedToday, context.memories)) {
      return replaceWorkItem(work, index, withNewExerciseRule(planned));
    }
  }
  return null;
}

function usedExerciseIdsExcept(
  work: readonly NeverLoggedWorkItem[],
  skipIndex: number,
): Set<string> {
  return new Set(
    work.filter((_, index) => index !== skipIndex).map((item) => item.exerciseId),
  );
}

function acceptNeverLoggedSwap(
  planned: NeverLoggedWorkItem,
  original: NeverLoggedWorkItem,
  usedToday: ReadonlySet<string>,
  memories: Record<string, ExerciseMemory>,
): boolean {
  if (planned.exerciseId === original.exerciseId || usedToday.has(planned.exerciseId)) {
    return false;
  }
  if (hasWorkTrainingLog(memories[planned.exerciseId])) {
    return false;
  }
  return isResolvedMoveNotHarder(planned.exerciseId, original.exerciseId);
}

function isResolvedMoveNotHarder(candidateId: string, plannedId: string): boolean {
  return isNotHarderThan(EXERCISE_GRAPH[candidateId], EXERCISE_GRAPH[plannedId]);
}

function difficultyOf(
  exercise: SeedExercise | undefined,
): NonNullable<SeedExercise["difficulty"]> {
  return exercise?.difficulty ?? "beginner";
}

function withNewExerciseRule<T extends NeverLoggedWorkItem>(planned: T): T {
  if (planned.ruleIds.includes("new_exercise")) {
    return planned;
  }
  return { ...planned, ruleIds: [...planned.ruleIds, "new_exercise"] };
}

function replaceWorkItem<T>(work: readonly T[], index: number, planned: T): T[] {
  const next = [...work];
  next[index] = planned;
  return next;
}

/**
 * Never-logged alternates for one slot, same-family first, then other
 * same-pattern moves that are not harder than the planned exercise.
 */
export function neverLoggedAlternates(
  slot: Pick<SeedSlot, "pattern">,
  plannedExerciseId: string,
  usedToday: ReadonlySet<string>,
  context: NeverLoggedContext,
): SeedExercise[] {
  const planned = EXERCISE_GRAPH[plannedExerciseId];
  const family = familyOf(plannedExerciseId);
  const usable = PLANNABLE_EXERCISES.filter((exercise) =>
    isNeverLoggedCandidate(exercise, slot.pattern, planned, usedToday, context),
  );
  return [...usable].sort((left, right) =>
    compareNeverLoggedCandidates(left, right, planned, family),
  );
}

function isNeverLoggedCandidate(
  exercise: SeedExercise,
  pattern: Pattern,
  planned: SeedExercise | undefined,
  usedToday: ReadonlySet<string>,
  context: NeverLoggedContext,
): boolean {
  if (exercise.pattern !== pattern) {
    return false;
  }
  if (usedToday.has(exercise.id) || exercise.id === planned?.id) {
    return false;
  }
  if (hasWorkTrainingLog(context.memories[exercise.id])) {
    return false;
  }
  if (!isUsableByAthlete(exercise, context.jointHistory, context.equipment, context.excluded)) {
    return false;
  }
  if (loadsPainJoint(exercise, context.readiness.painJoints)) {
    return false;
  }
  return isNotHarderThan(exercise, planned);
}

function loadsPainJoint(exercise: SeedExercise, painJoints: readonly string[]): boolean {
  return exercise.joints.some((joint) => painJoints.includes(joint));
}

function isNotHarderThan(
  candidate: SeedExercise | undefined,
  planned: SeedExercise | undefined,
): boolean {
  return tierIndex(difficultyOf(candidate)) <= tierIndex(difficultyOf(planned));
}

function compareNeverLoggedCandidates(
  left: SeedExercise,
  right: SeedExercise,
  planned: SeedExercise | undefined,
  family: string | undefined,
): number {
  return (
    familyRank(left, family) - familyRank(right, family) ||
    easierGap(left, planned) - easierGap(right, planned) ||
    sourceRank(left.id) - sourceRank(right.id) ||
    left.id.localeCompare(right.id)
  );
}

function familyRank(exercise: SeedExercise, family: string | undefined): number {
  if (!family) {
    return 1;
  }
  return familyOf(exercise.id) === family ? 0 : 1;
}

/** 0 when the candidate matches the planned level; larger when it is easier. */
function easierGap(candidate: SeedExercise, planned: SeedExercise | undefined): number {
  return tierIndex(difficultyOf(planned)) - tierIndex(difficultyOf(candidate));
}
