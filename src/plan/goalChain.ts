import { EXERCISE_GRAPH, requireExercise } from "../data/exerciseGraph";
import { pathTo } from "../data/goalPaths";
import type { SeedExercise } from "../data/seed";
import type { ExerciseMemory } from "../domain/types";
import { buildChainIds, type ChainGraph } from "../progress/chainMap";
import { distanceToTarget } from "../progress/targetDistance";
import { currentRungs, pathForGoal } from "./goalRung";
import type { StepContext } from "./ladderSteps";

/** The steps shown on the way to a target: its goal path (#443), else its Library chain. */
export function chainToward(targetId: string, graph: ChainGraph): string[] {
  if (graph[targetId] && pathForGoal(targetId)) {
    const steps = pathTo(targetId);
    if (steps.every((id) => graph[id])) {
      return steps;
    }
  }
  return buildChainIds(targetId, graph);
}

/** What decides which steps this athlete can be given; left out, every step can. */
export type AthleteLimits = Pick<StepContext, "equipment" | "jointHistory" | "excluded">;

const NO_LIMITS: AthleteLimits = { jointHistory: [], excluded: [] };

/**
 * The step a goal path puts this athlete on, by the planner's own rule, with
 * the path's neighbours as its links. Undefined without a path. When nothing
 * on the path can be given, the step they would be on.
 */
export function goalStep(
  targetId: string,
  memories: Readonly<Record<string, ExerciseMemory>>,
  limits: AthleteLimits = NO_LIMITS,
): SeedExercise | undefined {
  const rung = currentRungs(targetId, { memories, ...limits })[0] ?? currentRungs(targetId, { memories, ...NO_LIMITS })[0];
  return rung && { ...requireExercise(rung.exerciseId), easierId: rung.belowId, harderId: rung.nextId };
}

/** Steps left from `currentId` to the target, along its goal path when it has one. */
export function stepsLeft(currentId: string, targetId: string): number | null {
  if (!pathForGoal(targetId)) {
    return distanceToTarget(currentId, targetId).stepsToTarget;
  }
  const chain = chainToward(targetId, EXERCISE_GRAPH);
  const at = chain.indexOf(currentId);
  return at < 0 ? null : chain.length - 1 - at;
}
