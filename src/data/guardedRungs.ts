import { GOAL_PATHS, type GoalPath } from "./goalPaths";

/**
 * Skill steps kept long enough before the next one (#447, #451): each elite
 * path from its `guardedFrom` step up, its goals last. Ordinary moves lower on
 * a path (hollow hold, pull-up) keep the usual rules.
 */
interface GuardedLadder {
  /** Easiest first. */
  rungs: readonly string[];
  /** What the last rung leads to; more than one when goals share a path (bar and ring muscle-up). */
  goals: readonly string[];
}

/** Planche Lean supports the planche path without being a step on it. */
const PLANCHE_LEAN = "hf_31";

function guardedPart({ rungs, goalIds, guardedFrom }: GoalPath): GuardedLadder[] {
  if (guardedFrom === undefined) {
    return [];
  }
  const from = rungs.indexOf(guardedFrom);
  if (from < 0) {
    throw new Error(`${guardedFrom} is not a rung of the path to ${goalIds.join(", ")}`);
  }
  return [{ rungs: rungs.slice(from), goals: goalIds.filter((id) => !rungs.includes(id)) }];
}

export const GUARDED_LADDERS: readonly GuardedLadder[] = [
  ...GOAL_PATHS.flatMap(guardedPart),
  { rungs: [PLANCHE_LEAN], goals: [] },
];

interface Neighbours {
  previousId?: string;
  nextIds: readonly string[];
}

function neighboursIn({ rungs, goals }: GuardedLadder): [string, Neighbours][] {
  const steps = rungs.map((id, index): [string, Neighbours] => {
    const next = rungs[index + 1];
    return [id, { previousId: rungs[index - 1], nextIds: next ? [next] : goals }];
  });
  return [...steps, ...goals.map((id): [string, Neighbours] => [id, { previousId: rungs.at(-1), nextIds: [] }])];
}

const NEIGHBOURS: ReadonlyMap<string, Neighbours> = new Map(GUARDED_LADDERS.flatMap(neighboursIn));

export function isGuarded(exerciseId: string): boolean {
  return NEIGHBOURS.has(exerciseId);
}

export function guardedNeighbours(exerciseId: string): Neighbours {
  return NEIGHBOURS.get(exerciseId) ?? { nextIds: [] };
}
