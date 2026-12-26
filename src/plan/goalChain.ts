import { EXERCISE_GRAPH } from "../data/exerciseGraph";
import { pathTo } from "../data/goalPaths";
import type { ExerciseMemory } from "../domain/types";
import { buildChainIds, type ChainGraph } from "../progress/chainMap";
import { distanceToTarget } from "../progress/targetDistance";
import { currentRungs, pathForGoal } from "./goalRung";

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

/** The step a goal path puts this athlete on, by the planner's own rule. Undefined without a path. */
export function goalStartId(targetId: string, memories: Readonly<Record<string, ExerciseMemory>>): string | undefined {
  return currentRungs(targetId, { memories, jointHistory: [], excluded: [] })[0]?.exerciseId;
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
