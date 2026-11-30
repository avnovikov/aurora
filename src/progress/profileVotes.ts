import { sessionAgeWeight } from "../body/aggregate";
import type { Exercise, ExerciseMemory, Pattern, SkillTier } from "../domain/types";
import { effectiveSkillTier } from "../rules/skillDose";
import { hasTrainingSignal } from "./chainMap";
import {
  libraryFamilyLadderIndex,
  type FamilyLadderIndex,
} from "./familyLadderIndex";
import { ageInDays } from "./levelEvidence";
import { withinTierProgress } from "./withinTierProgress";

/** Drop Body-faded votes below this weight (#333). */
export const PROFILE_VOTE_MIN_WEIGHT = 0.05;

export interface ProfileVote {
  exerciseId: string;
  pattern: Pattern;
  tier: SkillTier;
  withinPercent: number;
  continuum: number;
  weight: number;
}

export interface CollectProfileVotesInput {
  graph: Readonly<Record<string, Exercise>>;
  memories: Readonly<Record<string, ExerciseMemory>>;
  now?: Date;
  index?: FamilyLadderIndex;
}

/**
 * Pattern-profile votes: Body-fresh candidates → cousin collapse → ladder tip
 * → scored votes (#333). Recency is applied before tip pick so a stale higher
 * rung does not erase a fresher lower tip.
 */
export function collectProfileVotes(input: CollectProfileVotesInput): ProfileVote[] {
  const now = input.now ?? new Date();
  const index = input.index ?? libraryFamilyLadderIndex();
  const fresh = candidateIds(input.graph, input.memories).filter((id) =>
    Boolean(voteWeight(input.memories[id]!, now)),
  );
  const tipIds = keepLadderTips(collapseCousins(fresh, input.graph), index);
  return tipIds.map((id) => voteFor(id, input.graph[id]!, input.memories[id]!, now));
}

function candidateIds(
  graph: Readonly<Record<string, Exercise>>,
  memories: Readonly<Record<string, ExerciseMemory>>,
): string[] {
  return Object.entries(memories)
    .filter(([id, memory]) => {
      if (!hasTrainingSignal(memory) || memory.bestReps === undefined) {
        return false;
      }
      return Boolean(graph[id]?.standards);
    })
    .map(([id]) => id);
}

/**
 * Prefer the unweighted twin when both have signal; otherwise keep the weighted
 * stand-in (#333).
 */
function collapseCousins(
  ids: readonly string[],
  graph: Readonly<Record<string, Exercise>>,
): string[] {
  const present = new Set(ids);
  const dropWeighted = new Set<string>();
  for (const id of ids) {
    const twin = graph[id]?.weightedId;
    if (twin && present.has(twin)) {
      dropWeighted.add(twin);
    }
  }
  return ids.filter((id) => !dropWeighted.has(id));
}

/** Per family, keep only the highest-rank id still present. */
function keepLadderTips(ids: readonly string[], index: FamilyLadderIndex): string[] {
  const byFamily = new Map<string, string[]>();
  const offLadder: string[] = [];

  for (const id of ids) {
    const member = index.byId.get(id);
    if (!member) {
      offLadder.push(id);
      continue;
    }
    const list = byFamily.get(member.familyId);
    if (list) {
      list.push(id);
    } else {
      byFamily.set(member.familyId, [id]);
    }
  }

  const tips = [...offLadder];
  for (const members of byFamily.values()) {
    tips.push(highestRankId(members, index));
  }
  return tips;
}

function highestRankId(members: readonly string[], index: FamilyLadderIndex): string {
  let bestId = members[0]!;
  let bestRank = index.byId.get(bestId)!.rank;
  for (let i = 1; i < members.length; i++) {
    const id = members[i]!;
    const rank = index.byId.get(id)!.rank;
    if (rank > bestRank) {
      bestId = id;
      bestRank = rank;
    }
  }
  return bestId;
}

function voteWeight(memory: ExerciseMemory, now: Date): number | null {
  if (!memory.lastSessionAt) {
    return null;
  }
  const weight = sessionAgeWeight(ageInDays(memory.lastSessionAt, now));
  return weight < PROFILE_VOTE_MIN_WEIGHT ? null : weight;
}

function voteFor(
  id: string,
  exercise: Exercise,
  memory: ExerciseMemory,
  now: Date,
): ProfileVote {
  const weight = voteWeight(memory, now);
  if (weight === null) {
    throw new Error(`voteFor requires a Body-fresh memory; got ${id}`);
  }
  const progress = withinTierProgress(memory.bestReps!, exercise.standards!);
  return {
    exerciseId: id,
    pattern: exercise.pattern,
    tier: effectiveSkillTier(memory, exercise, now),
    withinPercent: progress.withinPercent,
    continuum: progress.continuum,
    weight,
  };
}
