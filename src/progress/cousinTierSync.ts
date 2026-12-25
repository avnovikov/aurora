import { EXERCISE_GRAPH } from "../data/exerciseGraph";
import type { ExerciseMemory } from "../domain/types";
import { emptyMemory, maxOf, refreshSkillTier } from "./levelEvidence";

type WeightedGraph = Readonly<Record<string, { weightedId?: string }>>;

export interface SyncCousinLoggedTiersOptions {
  /** Sync only the cousin cluster containing this id. Omit to sync every cluster. */
  seedId?: string;
  /** Defaults to {@link EXERCISE_GRAPH}. Injected in unit tests. */
  graph?: WeightedGraph;
  now?: Date;
}

/** Unweighted ids that point at each weighted twin. */
function reverseWeightedMap(graph: WeightedGraph): Map<string, string[]> {
  const reverse = new Map<string, string[]>();
  for (const [id, exercise] of Object.entries(graph)) {
    const twin = exercise.weightedId;
    if (!twin) {
      continue;
    }
    const parents = reverse.get(twin) ?? [];
    parents.push(id);
    reverse.set(twin, parents);
  }
  return reverse;
}

/** All exercise ids in the weighted/unweighted cousin cluster for `seedId`. */
export function cousinCluster(seedId: string, graph: WeightedGraph): string[] {
  const reverse = reverseWeightedMap(graph);
  const twin = graph[seedId]?.weightedId ?? (reverse.has(seedId) ? seedId : undefined);
  if (!twin) {
    return [];
  }
  return [...new Set([twin, ...(reverse.get(twin) ?? [])])];
}

function raiseCluster(
  memories: Record<string, ExerciseMemory>,
  cluster: readonly string[],
  now: Date,
): Record<string, ExerciseMemory> {
  if (cluster.length < 2) {
    return memories;
  }
  const peak = maxOf(cluster.map((id) => memories[id]?.loggedTier));
  if (peak === undefined) {
    return memories;
  }

  let changed = false;
  const next = { ...memories };
  for (const id of cluster) {
    const current = next[id] ?? emptyMemory(id);
    const loggedTier = maxOf([current.loggedTier, peak]);
    if (loggedTier === undefined || loggedTier === current.loggedTier) {
      continue;
    }
    next[id] = refreshSkillTier({ ...current, loggedTier }, now);
    changed = true;
  }
  return changed ? next : memories;
}

/**
 * Raise-only sync of `loggedTier` across weighted cousins (#327).
 * Transfers the tier label only — never copies `bestReps`.
 */
export function syncCousinLoggedTiers(
  memories: Record<string, ExerciseMemory>,
  options: SyncCousinLoggedTiersOptions = {},
): Record<string, ExerciseMemory> {
  const graph = options.graph ?? EXERCISE_GRAPH;
  const now = options.now ?? new Date();

  if (options.seedId !== undefined) {
    return raiseCluster(memories, cousinCluster(options.seedId, graph), now);
  }

  const reverse = reverseWeightedMap(graph);
  let next = memories;
  for (const [twin, parents] of reverse) {
    next = raiseCluster(next, [twin, ...parents], now);
  }
  return next;
}
