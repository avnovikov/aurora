import { EXERCISE_GRAPH, requireExercise } from "../data/exerciseGraph";
import type { PlanQueue, SessionTemplate } from "../domain/program";
import type { ExerciseMemory, Pattern, SkillTier } from "../domain/types";
import { displayExerciseName, displayNameOf } from "../library/displayName";
import { addBlockToPlan } from "./blockActions";
import { currentRungs, pathForGoal } from "./goalRung";
import { familyOf, workingStep, type StepContext } from "./ladderSteps";
import {
  chooseTemplateForExercise,
  defaultPlanDayIndex,
  hasProgressionPath,
  pickBestSlotId,
  pickLevelAppropriateStep,
  placeTemplateAt,
  type ExerciseLike,
} from "./pathPlacement";
import {
  listResolvedTemplates,
  setSlotExercise,
  setTemplateTarget,
} from "./templates";

export interface AddToPlanResult {
  templateId: string;
  templateName: string;
  slotId: string;
  exerciseId: string;
  exerciseName: string;
  message: string;
}

export interface GeneratePlanResult {
  /** Generated day ids (A/B/C skill block when the move sits on a ladder). */
  dayIds: string[];
  targetExerciseId: string;
  /** Lead / working move on day A when known. */
  workingExerciseId?: string;
  queue: PlanQueue;
  message: string;
  /** @deprecated Single-template Generate path only. */
  templateId?: string;
  /** @deprecated Single-template Generate path only. */
  templateName?: string;
}

/** Library memory fields that can dose a single-slot working step. */
type AthleteTierMemory = Pick<ExerciseMemory, "skillTier" | "declaredTier">;

interface WorkingStep {
  id: string;
  name: string;
  pattern: Pattern;
}

interface GenerateTowardInput {
  exercise: ExerciseLike;
  queue: PlanQueue;
  /** Athlete filters + plan level for block dosing and ladder picks. */
  context: StepContext;
  memory?: AthleteTierMemory;
  random?: () => number;
}

/** Nothing on the way to a goal can be given to this athlete; the message says so (#443). */
export class NoPathStepError extends Error {}

/**
 * Insert the level-appropriate chain step into a chosen plan day slot.
 * Stays in that procedure until the athlete advances and re-generates / re-adds.
 */
export function addExerciseToPlanDay(input: {
  templateId: string;
  exercise: ExerciseLike;
  memory?: AthleteTierMemory;
  /** When set, prefer the family ladder working step over the easierId chain. */
  context?: StepContext;
  random?: () => number;
}): AddToPlanResult {
  const working = resolveWorkingStep(input);
  const template = requireTemplate(input.templateId);
  const slotId = assignWorkingToBestSlot(
    template,
    working,
    input.random ?? Math.random,
  );
  return {
    templateId: input.templateId,
    templateName: template.name,
    slotId,
    exerciseId: working.id,
    exerciseName: working.name,
    message: `Added ${displayExerciseName(working.name)} to ${template.name} (stays until you outgrow this level).`,
  };
}

/**
 * Build a plan toward the skill: when the move sits on a Library ladder,
 * enqueue a full A/B/C skill block (#379). Otherwise fall back to editing one
 * seed template (legacy path for unladdered moves).
 */
export function generatePlanTowardExercise(input: GenerateTowardInput): GeneratePlanResult {
  if (pathForGoal(input.exercise.id) || familyOf(input.exercise.id, input.context)) {
    // Pass context unchanged — do not promote Library declared tier to plan-wide level.
    return generateSkillBlockToward(input);
  }
  return generateSingleDayToward(input);
}

/** A/B/C skill block via the same path as Plan → Add days. */
function generateSkillBlockToward(input: GenerateTowardInput): GeneratePlanResult {
  const { exercise, queue, context } = input;
  // Same placement as Plan → Add days: after today when the queue has one.
  const { days, queue: nextQueue } = addBlockToPlan({
    kind: "skill",
    target: exercise.id,
    context,
    queue,
    index: Math.min(1, queue.items.length),
  });
  const targetName = displayNameOf(exercise.id, EXERCISE_GRAPH);
  const dayNames = days.map((day) => day.name).join(", ");
  return {
    dayIds: days.map((day) => day.id),
    targetExerciseId: exercise.id,
    workingExerciseId: days[0]?.slots[0]?.exerciseId,
    queue: nextQueue,
    message: `Added ${days.length} days toward ${targetName} (${dayNames}).`,
  };
}

/** Legacy: mutate one seed template and queue it for tomorrow. */
function generateSingleDayToward(input: GenerateTowardInput): GeneratePlanResult {
  const working = resolveWorkingStep(input);
  const template = chooseTemplateForExercise(
    listResolvedTemplates(),
    input.exercise,
  );
  setTemplateTarget(template.id, input.exercise.id);
  assignWorkingToBestSlot(template, working, input.random ?? Math.random);

  const tomorrowIndex = defaultPlanDayIndex(input.queue.items.length);
  const nextQueue = placeTemplateAt(input.queue, template.id, tomorrowIndex);
  const targetName = displayNameOf(input.exercise.id, EXERCISE_GRAPH);

  return {
    dayIds: [template.id],
    templateId: template.id,
    templateName: template.name,
    targetExerciseId: input.exercise.id,
    workingExerciseId: working.id,
    queue: nextQueue,
    message: `Generated ${template.name} toward ${targetName}: work ${displayExerciseName(working.name)}, queued for tomorrow.`,
  };
}

/** Prefer family working step; else easierId/harderId chain (#379). */
function resolveWorkingStep(input: {
  exercise: ExerciseLike;
  memory?: AthleteTierMemory;
  context?: StepContext;
}): WorkingStep {
  assertHasPath(input.exercise);
  const fromFamily = familyWorkingStep(
    input.exercise.id,
    input.context,
    input.memory,
  );
  if (fromFamily) {
    return fromFamily;
  }
  return chainWorkingStep(input.exercise, input.memory);
}

function chainWorkingStep(
  exercise: ExerciseLike,
  memory: AthleteTierMemory | undefined,
): WorkingStep {
  const id = pickLevelAppropriateStep(
    exercise.id,
    EXERCISE_GRAPH,
    athleteTierOf(memory),
    exercise.id,
  );
  const step = EXERCISE_GRAPH[id];
  if (!step) {
    throw new Error(`Unknown working exercise: ${id}`);
  }
  return toWorkingStep(step);
}

/**
 * Single-slot Add-to-plan: may dose from Library declared tier when Plan Level
 * is auto (`withDoseLevel`). Skill-block Generate must not use this for the
 * plan-wide context passed to `addBlockToPlan`.
 */
function familyWorkingStep(
  exerciseId: string,
  context: StepContext | undefined,
  memory: AthleteTierMemory | undefined,
): WorkingStep | undefined {
  if (!context) {
    return undefined;
  }
  // An elite goal starts on its path's current step, whatever the plan level (#443).
  const rung = currentRungs(exerciseId, context)[0];
  if (rung) {
    return toWorkingStep(requireExercise(rung.exerciseId));
  }
  if (pathForGoal(exerciseId)) {
    throw new NoPathStepError(`No step toward ${displayNameOf(exerciseId, EXERCISE_GRAPH)} fits your equipment, joints and exclusions`);
  }
  const familyId = familyOf(exerciseId, context);
  if (!familyId) {
    return undefined;
  }
  const member = workingStep(familyId, withDoseLevel(context, memory));
  return member ? toWorkingStep(member.exercise) : undefined;
}

function withDoseLevel(
  context: StepContext,
  memory?: AthleteTierMemory,
): StepContext {
  if (context.level) {
    return context;
  }
  const fromMemory = athleteTierOf(memory);
  return fromMemory ? { ...context, level: fromMemory } : context;
}

function toWorkingStep(exercise: {
  id: string;
  name: string;
  pattern: Pattern;
}): WorkingStep {
  return { id: exercise.id, name: exercise.name, pattern: exercise.pattern };
}

function assignWorkingToBestSlot(
  template: SessionTemplate,
  working: WorkingStep,
  random: () => number,
): string {
  const slotId = pickBestSlotId(template.slots, working, random);
  setSlotExercise(template.id, slotId, working.id);
  return slotId;
}

function athleteTierOf(memory?: AthleteTierMemory): SkillTier | undefined {
  return memory?.skillTier ?? memory?.declaredTier;
}

function assertHasPath(exercise: ExerciseLike): void {
  if (!hasProgressionPath(exercise) && !familyOf(exercise.id) && !pathForGoal(exercise.id)) {
    throw new Error(`Exercise ${exercise.id} has no progression path`);
  }
}

function requireTemplate(templateId: string): SessionTemplate {
  const template = listResolvedTemplates().find((item) => item.id === templateId);
  if (!template) {
    throw new Error(`Unknown template: ${templateId}`);
  }
  return template;
}
