import { requireExercise } from "../data/exerciseGraph";
import type { GoalPath } from "../data/goalPaths";
import { guardedNeighbours } from "../data/guardedRungs";
import type { SeedExercise } from "../data/seed";
import type { BlockEmphasis } from "../domain/program";
import { tierIndex } from "../domain/skillTier";
import { plateauOf } from "../rules/rungPlateau";
import type { Pattern } from "../domain/types";
import type { SlotPick } from "./generateBlock";
import { currentRungs, pathForGoal } from "./goalRung";
import { canBeGiven, familyOf, familyTier, type StepContext } from "./ladderSteps";

const MAX_SUPPORT = 2;

/** How a goal with a path leads a day. No move: nothing on the path can be given to this athlete. */
export interface GoalLead {
  path: GoalPath;
  move?: { exercise: SeedExercise; step: "current" | "below" };
}

/**
 * The goal's slot for a day (#443): A the current step, B the step below it
 * (or the current step again), C the current step, or the next prerequisite
 * when several are missing. Undefined for a goal without a path.
 */
export function goalLead(goalId: string, emphasis: BlockEmphasis, ctx: StepContext): GoalLead | undefined {
  const path = pathForGoal(goalId);
  if (!path) {
    return undefined;
  }
  const [first, second] = currentRungs(goalId, ctx);
  if (!first) {
    return { path };
  }
  if (emphasis === "easier" && first.belowId) {
    return { path, move: { exercise: requireExercise(first.belowId), step: "below" } };
  }
  const rung = emphasis === "focus" ? (second ?? first) : first;
  return { path, move: { exercise: requireExercise(rung.exerciseId), step: "current" } };
}

/** The path's accessory moves this athlete can be given, none above their level unless they are stuck. */
export function supportMoves({ path, move }: GoalLead, ctx: StepContext): SeedExercise[] {
  return path.support
    .map((id) => requireExercise(id))
    .filter((exercise) => exercise.id !== move?.exercise.id && canBeGiven(exercise, ctx))
    .filter((exercise) => isWithinLevel(exercise, ctx) || needsMoreSupport(move, ctx))
    .slice(0, MAX_SUPPORT);
}

/** Stuck on a step at intermediate level or above: the path's harder support moves come in too (#451). */
function needsMoreSupport(move: GoalLead["move"], ctx: StepContext): boolean {
  if (!move) {
    return false;
  }
  const { id } = move.exercise;
  const stepIds = move.step === "below" ? guardedNeighbours(id).nextIds : [id];
  return stepIds.some((stepId) => {
    const memory = ctx.memories[stepId];
    return memory !== undefined && plateauOf(requireExercise(stepId), memory) === "assist";
  });
}

function isWithinLevel(exercise: SeedExercise, ctx: StepContext): boolean {
  const family = familyOf(exercise.id, ctx);
  const level = ctx.level ?? (family ? familyTier(family, ctx) : "beginner");
  return tierIndex(exercise.difficulty ?? "beginner") <= tierIndex(level);
}

type Direction = "push" | "pull" | "other";

function directionOf(pattern: Pattern): Direction {
  if (pattern.endsWith("_push")) {
    return "push";
  }
  return pattern.endsWith("_pull") ? "pull" : "other";
}

/**
 * Puts each supporting move in place of an ordinary one: the last slot that
 * works in the same direction, so a push goal keeps its pulling. The goal's
 * own slot (the first) is never replaced.
 */
export function withSupport(picks: readonly SlotPick[], support: readonly SeedExercise[]): SlotPick[] {
  const result = [...picks];
  const replaced = new Set<number>();
  for (const exercise of support) {
    if (result.some(({ member }) => member.exercise.id === exercise.id)) {
      continue;
    }
    const open = result.map((_, index) => index).filter((index) => index > 0 && !replaced.has(index));
    const direction = directionOf(exercise.pattern);
    const at = open.findLast((index) => directionOf(result[index]!.member.exercise.pattern) === direction) ?? open.at(-1);
    if (at !== undefined) {
      result[at] = {
        spec: { id: `support_${at}`, label: "Support", family: "", pattern: exercise.pattern },
        member: { exercise, rank: 0 },
        // Support must not run ahead of the goal's own slot.
        goalStep: "below",
      };
      replaced.add(at);
    }
  }
  return result;
}
