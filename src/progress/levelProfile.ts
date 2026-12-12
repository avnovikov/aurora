import { SKILL_TIER_LABELS, tierIndex } from "../domain/skillTier";
import type { Pattern, SkillTier } from "../domain/types";
import {
  collectProfileVotes,
  type CollectProfileVotesInput,
  type ProfileVote,
} from "./profileVotes";

export interface PatternProfileRow {
  pattern: Pattern;
  tier: SkillTier;
  tierLabel: string;
  withinPercent: number;
  /** 0–100 for CSS width of the continuum bar. */
  continuumPercent: number;
  exerciseIds: string[];
  /** Day-over-day within-% change for this pattern (#377). */
  deltaPercent?: number;
}

export interface LevelProfileModel {
  rows: PatternProfileRow[];
}

export function buildLevelProfile(input: CollectProfileVotesInput): LevelProfileModel {
  const byPattern = groupVotesByPattern(collectProfileVotes(input));
  const rows = [...byPattern.entries()]
    .map(([pattern, members]) => profileRowFromVotes(pattern, members))
    .sort((a, b) => a.continuumPercent - b.continuumPercent);
  return { rows };
}

function groupVotesByPattern(votes: readonly ProfileVote[]): Map<Pattern, ProfileVote[]> {
  const byPattern = new Map<Pattern, ProfileVote[]>();
  for (const vote of votes) {
    const list = byPattern.get(vote.pattern);
    if (list) {
      list.push(vote);
    } else {
      byPattern.set(vote.pattern, [vote]);
    }
  }
  return byPattern;
}

function profileRowFromVotes(
  pattern: Pattern,
  votes: readonly ProfileVote[],
): PatternProfileRow {
  const tier = weightedMedianTier(votes);
  const atTier = votes.filter((vote) => vote.tier === tier);
  assertNonEmpty(atTier, "median tier must match at least one pattern vote");

  return {
    pattern,
    tier,
    tierLabel: SKILL_TIER_LABELS[tier],
    withinPercent: Math.round(weightedMean(atTier, (vote) => vote.withinPercent)),
    continuumPercent: Math.round(weightedMean(atTier, (vote) => vote.continuum * 100)),
    exerciseIds: votes.map((vote) => vote.exerciseId),
  };
}

/** Weighted median of skill tiers; on an exact half-weight split, prefer the lower tier. */
export function weightedMedianTier(votes: readonly ProfileVote[]): SkillTier {
  assertNonEmpty(votes, "weightedMedianTier requires at least one vote");
  const sorted = [...votes].sort((a, b) => tierIndex(a.tier) - tierIndex(b.tier));
  const half = sorted.reduce((sum, vote) => sum + vote.weight, 0) / 2;
  let seen = 0;
  for (const vote of sorted) {
    seen += vote.weight;
    if (seen >= half) {
      return vote.tier;
    }
  }
  return sorted[sorted.length - 1]!.tier;
}

function weightedMean(
  votes: readonly ProfileVote[],
  valueOf: (vote: ProfileVote) => number,
): number {
  assertNonEmpty(votes, "weightedMean requires at least one value");
  let sum = 0;
  let weight = 0;
  for (const vote of votes) {
    sum += valueOf(vote) * vote.weight;
    weight += vote.weight;
  }
  if (weight <= 0) {
    throw new Error(`weightedMean requires positive total weight; got ${weight}`);
  }
  return sum / weight;
}

function assertNonEmpty<T>(
  values: readonly T[],
  message: string,
): asserts values is readonly [T, ...T[]] {
  if (values.length === 0) {
    throw new Error(message);
  }
}
