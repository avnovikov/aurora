import type { PlanQueue, SessionTemplate } from "../domain/program";
import type { SkillTier } from "../domain/types";
import { loadMemories, saveMemories } from "../session/history";
import {
  generateBlock,
  generateMissingBlockDays,
  plannedExerciseIds,
  type BlockInput,
  type BlockLetter,
  type ContinuationInput,
} from "./generateBlock";
import { generateJointCareDay } from "./jointCareDay";
import type { StepContext } from "./ladderSteps";
import { declareLevelForDays } from "./levelDeclare";
import { getPlanDay, savePlanDays } from "./planDays";
import { findTemplate } from "./templates";

/** Sessions left between the days of one block, so an area is not trained back to back. */
const BLOCK_SPACING = 2;

/**
 * Queue with a block's days inserted: the first at `index`, each later day
 * `BLOCK_SPACING` positions after the previous one (or at the end when the
 * queue is shorter). Nothing already queued is removed.
 */
export function placeBlock(queue: PlanQueue, dayIds: readonly string[], index: number): PlanQueue {
  if (!Number.isInteger(index) || index < 0 || index > queue.items.length) {
    throw new Error(`block index out of range: ${index}`);
  }
  const items = [...queue.items];
  let at = index;
  for (const dayId of dayIds) {
    const position = Math.min(at, items.length);
    items.splice(position, 0, dayId);
    at = position + BLOCK_SPACING;
  }
  return { items };
}

/** With a plan level set, record it on the generated moves so sessions are dosed at that level. */
function declarePlanLevel(days: readonly SessionTemplate[], level: SkillTier | undefined): void {
  if (level) {
    saveMemories(declareLevelForDays(loadMemories(), days, level, new Date()));
  }
}

function persistGeneratedDays(days: readonly SessionTemplate[], level: SkillTier | undefined): void {
  savePlanDays(days);
  declarePlanLevel(days, level);
}

export interface AddBlockResult {
  days: SessionTemplate[];
  /** The queue with the block placed; the caller saves it. */
  queue: PlanQueue;
}

/**
 * Generate a block, store its days, and return the queue with them placed
 * (first day at `index`). The days are saved here so the returned queue can
 * be saved without dangling ids.
 */
export function addBlockToPlan(input: BlockInput & { queue: PlanQueue; index: number }): AddBlockResult {
  const days = generateBlock(input);
  const queue = placeBlock(input.queue, days.map((day) => day.id), input.index);
  persistGeneratedDays(days, input.context.level);
  return { days, queue };
}

/**
 * Generate a Joint care day, store it, and return the queue with it at
 * `index` (the end by default). The caller saves the queue.
 */
export function addJointCareDay(input: { queue: PlanQueue; context: StepContext; index?: number; newId?: () => string }): AddBlockResult {
  const day = generateJointCareDay(input.context, input.newId);
  const queue = placeBlock(input.queue, [day.id], input.index ?? input.queue.items.length);
  persistGeneratedDays([day], undefined);
  return { days: [day], queue };
}

/** Stored block days still sitting on the queue for `blockId`. */
function daysOnQueueForBlock(queue: PlanQueue, blockId: string): SessionTemplate[] {
  const days: SessionTemplate[] = [];
  for (const id of queue.items) {
    const day = findTemplate(id) ?? getPlanDay(id);
    if (day?.block?.id === blockId) {
      days.push(day);
    }
  }
  return days;
}

function presentBlockLetters(queue: PlanQueue, blockId: string): BlockLetter[] {
  return daysOnQueueForBlock(queue, blockId).map((day) => day.block!.letter);
}

/**
 * What this block already planned: the closed day's slots plus every sibling
 * still on the queue. Logged workouts alone are not enough (#344).
 */
export function collectBlockPlannedExerciseIds(
  finished: SessionTemplate,
  queue: PlanQueue,
): Set<string> {
  const ids = new Set<string>(plannedExerciseIds(finished));
  const blockId = finished.block?.id;
  if (!blockId) {
    return ids;
  }
  for (const day of daysOnQueueForBlock(queue, blockId)) {
    for (const exerciseId of plannedExerciseIds(day)) {
      ids.add(exerciseId);
    }
  }
  return ids;
}

/**
 * After a generated block day finishes: append any missing A/B/C days for that
 * block so the queue always keeps all three letters (#287). New days softly
 * avoid exercises already planned on the finished day and siblings (#344).
 */
export function replenishBlockOnQueue(input: ContinuationInput & { queue: PlanQueue }): PlanQueue {
  const blockId = input.finished.block?.id;
  if (!blockId) {
    return input.queue;
  }
  const missing = generateMissingBlockDays({
    ...input,
    presentLetters: presentBlockLetters(input.queue, blockId),
    blockPlannedExerciseIds:
      input.blockPlannedExerciseIds ??
      collectBlockPlannedExerciseIds(input.finished, input.queue),
  });
  if (missing.length === 0) {
    return input.queue;
  }
  persistGeneratedDays(missing, input.context.level);
  return { items: [...input.queue.items, ...missing.map((day) => day.id)] };
}
