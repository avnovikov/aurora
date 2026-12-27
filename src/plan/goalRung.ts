import { EXERCISE_GRAPH } from "../data/exerciseGraph";
import { guardedNeighbours } from "../data/guardedRungs";
import { GOAL_PATH_ONLY, goalPathOf, stepsTo, type GoalPath } from "../data/goalPaths";
import type { SeedExercise } from "../data/seed";
import { tierIndex } from "../domain/skillTier";
import type { ExerciseMemory } from "../domain/types";
import { effectiveSkillTier, meetsStandard } from "../rules/skillDose";
import { canBeGiven, type StepContext } from "./ladderSteps";

type RungContext = Pick<StepContext, "memories" | "equipment" | "jointHistory" | "excluded">;

/** Where an athlete stands on the way to a goal: the step to train now and its neighbours. */
export interface GoalRung {
  exerciseId: string;
  /** The nearest easier step this athlete can be given. */
  belowId?: string;
  /** The next step, once this one is owned and nothing else is required first. */
  nextId?: string;
}

/**
 * The path a goal follows. A step along another path counts as a goal of its
 * own when it is elite or exists only for the paths; an ordinary move (a
 * pull-up, a handstand) keeps its ladder.
 */
export function pathForGoal(goalId: string): GoalPath | undefined {
  const path = goalPathOf(goalId);
  const isGoal =
    path?.goalIds.includes(goalId) || GOAL_PATH_ONLY.has(goalId) || EXERCISE_GRAPH[goalId]?.difficulty === "elite";
  return isGoal ? path : undefined;
}

/** Results or a level the athlete set, never the plan level: it is only a dose default. */
function ownEvidence(id: string, ctx: RungContext): { exercise: SeedExercise; memory: ExerciseMemory } | undefined {
  const exercise = EXERCISE_GRAPH[id];
  const memory = ctx.memories[id];
  return exercise && memory ? { exercise, memory: { ...memory, planTier: undefined } } : undefined;
}

/** Library entries for the same skill: owning either one counts. */
const SAME_SKILL: Readonly<Record<string, string>> = {
  hf_62: "wger_1742", // Full Back Lever, Back Lever
  wger_1742: "hf_62",
};

function isOwned(id: string, ctx: RungContext): boolean {
  return [id, SAME_SKILL[id]].some((entry) => {
    const found = entry ? ownEvidence(entry, ctx) : undefined;
    return found !== undefined && meetsStandard(found.exercise, found.memory);
  });
}

/**
 * A guarded step the athlete belongs on: they said they can hold it, or have
 * held it with no step below still unfinished. Trying a hard step once is not
 * enough, and results then correct a level set too high (#447).
 */
function isGuardedUnderWay({ exerciseId, rung, declaredTier }: ExerciseMemory, ctx: RungContext): boolean {
  const { previousId } = guardedNeighbours(exerciseId);
  const isBelowUnfinished = previousId !== undefined && ctx.memories[previousId]?.rung !== undefined && !isOwned(previousId, ctx);
  const saidSo = declaredTier !== undefined && tierIndex(declaredTier) >= tierIndex("intermediate");
  return saidSo || (rung?.reached === true && !isBelowUnfinished);
}

function isSteppedBack(id: string | undefined, ctx: RungContext): boolean {
  return id !== undefined && ctx.memories[id]?.rung?.steppedBack !== undefined;
}

/** Holding a step at the intermediate standard shows the steps below it are done. */
function isWellUnderWay(id: string, ctx: RungContext): boolean {
  const found = ownEvidence(id, ctx);
  if (found?.memory.rung) {
    return isGuardedUnderWay(found.memory, ctx);
  }
  return found !== undefined && tierIndex(effectiveSkillTier(found.memory, found.exercise)) >= tierIndex("intermediate");
}

function isUsable(id: string, ctx: RungContext): boolean {
  const exercise = EXERCISE_GRAPH[id];
  return exercise !== undefined && canBeGiven(exercise, ctx);
}

/** The nearest step below one that was too hard, past any other that was too hard as well. */
function stepBelowBlocked(steps: readonly string[], from: number, ctx: RungContext): number {
  let index = from;
  while (index > 0 && isSteppedBack(steps[index], ctx)) {
    index -= 1;
  }
  return index;
}

/** The step after the highest owned one; the goal itself once everything below it is owned. */
function currentIndex(steps: readonly string[], ctx: RungContext): number {
  for (let index = steps.length - 1; index >= 0; index -= 1) {
    if (isOwned(steps[index]!, ctx)) {
      return Math.min(index + 1, steps.length - 1);
    }
    if (isSteppedBack(steps[index], ctx)) {
      return stepBelowBlocked(steps, index, ctx);
    }
    if (isWellUnderWay(steps[index]!, ctx)) {
      return index;
    }
  }
  return 0;
}

function unmetFor(path: GoalPath, stepId: string, ctx: RungContext): string[] {
  return (path.requires?.[stepId] ?? []).filter((id) => !isOwned(id, ctx));
}

/** The step at `index`, or the nearest easier one that gear, joints and exclusions allow. */
function rungAt(path: GoalPath, steps: readonly string[], index: number, ctx: RungContext): GoalRung | undefined {
  const usable = (from: number): number => {
    let at = from;
    while (at >= 0 && !isUsable(steps[at]!, ctx)) {
      at -= 1;
    }
    return at;
  };
  const at = usable(index);
  if (at < 0) {
    return undefined;
  }
  const below = steps[usable(at - 1)];
  const next = steps[at + 1];
  const nextReady = next !== undefined && isUsable(next, ctx) && unmetFor(path, next, ctx).length === 0;
  return {
    exerciseId: steps[at]!,
    ...(below ? { belowId: below } : {}),
    ...(nextReady ? { nextId: next } : {}),
  };
}

function rungsToward(path: GoalPath, goalId: string, ctx: RungContext, visited: ReadonlySet<string>): GoalRung[] {
  const steps = stepsTo(path, goalId);
  const index = currentIndex(steps, ctx);
  const seen = new Set([...visited, goalId]);
  const stepId = steps[index]!;
  // Someone already training a step is past what it asked for.
  const unmet = isWellUnderWay(stepId, ctx) ? [] : unmetFor(path, stepId, ctx);
  const prerequisites = unmet
    .filter((id) => !seen.has(id))
    .flatMap((id) => prerequisiteRung(id, ctx, seen) ?? []);
  if (prerequisites.length > 0) {
    return uniqueRungs(prerequisites);
  }
  // A prerequisite that cannot be trained here (no gear, a bad joint) is not a way past it.
  const rung = rungAt(path, steps, unmet.length > 0 ? index - 1 : index, ctx);
  return rung ? [rung] : [];
}

/** The current step of a prerequisite's own path, or the prerequisite itself when it has none. */
function prerequisiteRung(id: string, ctx: RungContext, visited: ReadonlySet<string>): GoalRung | undefined {
  const own = goalPathOf(id);
  if (own) {
    return rungsToward(own, id, ctx, visited)[0];
  }
  return isUsable(id, ctx) ? { exerciseId: id } : undefined;
}

function uniqueRungs(rungs: readonly GoalRung[]): GoalRung[] {
  return rungs.filter(({ exerciseId }, index) => rungs.findIndex((rung) => rung.exerciseId === exerciseId) === index);
}

/**
 * What to train now for a goal: its current step, or the current step of each
 * prerequisite still missing. Empty when the goal has no path, or nothing on
 * it can be given to this athlete.
 */
export function currentRungs(goalId: string, ctx: RungContext): GoalRung[] {
  const path = pathForGoal(goalId);
  return path ? rungsToward(path, goalId, ctx, new Set()) : [];
}

/** The nearest easier step of a move's own path that this athlete can be given. */
export function easierOnPath(exerciseId: string, ctx: RungContext, avoid: ReadonlySet<string> = new Set()): SeedExercise | undefined {
  const path = goalPathOf(exerciseId);
  const below = path ? stepsTo(path, exerciseId).slice(0, -1).reverse() : [];
  const id = below.find((step) => !avoid.has(step) && isUsable(step, ctx));
  return id ? EXERCISE_GRAPH[id] : undefined;
}

/** False for a goal, or a step made for one, that this athlete has not reached yet. */
export function isWithinReach(exerciseId: string, ctx: RungContext): boolean {
  return !pathForGoal(exerciseId) || currentRungs(exerciseId, ctx).some((rung) => rung.exerciseId === exerciseId);
}

/** The easier and harder step around a move already chosen for a goal. */
export function goalLinks(goalId: string, exerciseId: string, ctx: RungContext): Omit<GoalRung, "exerciseId"> | undefined {
  const goalPath = pathForGoal(goalId);
  if (!goalPath) {
    return undefined;
  }
  const own = stepsTo(goalPath, goalId).includes(exerciseId)
    ? { path: goalPath, steps: stepsTo(goalPath, goalId) }
    : prerequisiteSteps(goalPath, exerciseId, new Set([goalId]));
  if (!own) {
    return undefined;
  }
  const rung = rungAt(own.path, own.steps, own.steps.indexOf(exerciseId), ctx);
  return rung?.exerciseId === exerciseId ? { belowId: rung.belowId, nextId: rung.nextId } : undefined;
}

/** The steps of the prerequisite path that holds this move, followed through nested prerequisites. */
function prerequisiteSteps(
  path: GoalPath,
  exerciseId: string,
  visited: ReadonlySet<string>,
): { path: GoalPath; steps: readonly string[] } | undefined {
  for (const id of Object.values(path.requires ?? {}).flat()) {
    const own = visited.has(id) ? undefined : goalPathOf(id);
    if (!own) {
      continue;
    }
    const steps = stepsTo(own, id);
    const found = steps.includes(exerciseId)
      ? { path: own, steps }
      : prerequisiteSteps(own, exerciseId, new Set([...visited, id]));
    if (found) {
      return found;
    }
  }
  return undefined;
}
