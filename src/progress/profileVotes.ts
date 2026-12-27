import { sessionAgeWeight } from "../body/aggregate";
import type { HistoryEntry } from "../domain/program";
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

/** Joint-care ladders: kept in their pattern for planning, but no measure of its strength (#460). */
const CARE_FAMILIES: ReadonlySet<string> = new Set(["adductor"]);

/** Whether this move says something about the level of its pattern. */
export function countsForProfile(id: string, index: FamilyLadderIndex = libraryFamilyLadderIndex()): boolean {
  const family = index.byId.get(id)?.familyId;
  return family === undefined || !CARE_FAMILIES.has(family);
}

/** Distinct History training days before a tip can displace a mature lower tip (#395). */
export const TIP_MATURITY_MIN_DAYS = 3;

export type DayKeyFn = (instant: Date) => string;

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
  /** When present, tip pick prefers mature ladder tips (#395). */
  history?: readonly HistoryEntry[];
  dayKeyOf?: DayKeyFn;
  /** Count maturity days only on or before this YYYY-MM-DD (day-delta replay). */
  maturityAsOfDayKey?: string;
}

/**
 * Pattern-profile votes: Body-fresh candidates → cousin collapse → ladder tip
 * → scored votes (#333). Recency is applied before tip pick so a stale higher
 * rung does not erase a fresher lower tip. With History, tip pick prefers a
 * mature tip (≥3 distinct training days) over a brand-new higher rung (#395).
 */
export function collectProfileVotes(input: CollectProfileVotesInput): ProfileVote[] {
  const now = input.now ?? new Date();
  const index = input.index ?? libraryFamilyLadderIndex();
  const fresh = candidateIds(input.graph, input.memories).filter(
    (id) => countsForProfile(id, index) && voteWeight(input.memories[id]!, now) !== null,
  );
  const dayCounts = trainingDayCounts(
    input.history ?? [],
    input.dayKeyOf ?? utcDayKeyFallback,
    input.maturityAsOfDayKey,
  );
  const tipIds = keepLadderTips(collapseCousins(fresh, input.graph), index, dayCounts);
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

/**
 * Per family, keep the highest-rank mature tip when any exist; otherwise the
 * highest-rank tip among Body-fresh members (#333 / #395).
 */
function keepLadderTips(
  ids: readonly string[],
  index: FamilyLadderIndex,
  dayCounts: ReadonlyMap<string, number>,
): string[] {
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
    tips.push(pickFamilyTip(members, index, dayCounts));
  }
  return tips;
}

function pickFamilyTip(
  members: readonly string[],
  index: FamilyLadderIndex,
  dayCounts: ReadonlyMap<string, number>,
): string {
  const mature = members.filter(
    (id) => (dayCounts.get(id) ?? 0) >= TIP_MATURITY_MIN_DAYS,
  );
  // Empty History → no mature ids → same highest-rank pick as #333.
  return highestRankId(mature.length > 0 ? mature : members, index);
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

function trainingDayCounts(
  history: readonly HistoryEntry[],
  dayKeyOf: DayKeyFn,
  onOrBeforeDayKey: string | undefined,
): Map<string, number> {
  const daysByExercise = new Map<string, Set<string>>();
  for (const entry of history) {
    for (const set of entry.sets ?? []) {
      if (set.completedReps <= 0) {
        continue;
      }
      const dayKey = dayKeyOf(new Date(set.loggedAt));
      if (onOrBeforeDayKey !== undefined && dayKey > onOrBeforeDayKey) {
        continue;
      }
      const days = daysByExercise.get(set.exerciseId) ?? new Set<string>();
      daysByExercise.set(set.exerciseId, days);
      days.add(dayKey);
    }
  }
  return new Map(
    [...daysByExercise].map(([id, days]) => [id, days.size]),
  );
}

/** UTC YYYY-MM-DD — default when callers omit dayKeyOf (tests / no History). */
function utcDayKeyFallback(instant: Date): string {
  return instant.toISOString().slice(0, 10);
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
