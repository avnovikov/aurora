import { SKILL_TIER_LABELS } from "../domain/skillTier";
import type { Pattern, SkillTier } from "../domain/types";
import {
  collectProfileVotes,
  type CollectProfileVotesInput,
  type ProfileVote,
} from "./profileVotes";
import { tierProgressFromContinuum } from "./withinTierProgress";

export interface PatternProfileRow {
  pattern: Pattern;
  tier: SkillTier;
  tierLabel: string;
  withinPercent: number;
  /** 0–100 for CSS width of the continuum bar. */
  continuumPercent: number;
  /** Continuum points vs prior tip training day; set by withProfileDayDeltas. */
  deltaPercent?: number;
  exerciseIds: string[];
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

/**
 * Body-weighted mean continuum across all tip votes (#393). Tier / within-%
 * come from that average so one soft tip cannot snap the pattern to Novice.
 */
function profileRowFromVotes(
  pattern: Pattern,
  votes: readonly ProfileVote[],
): PatternProfileRow {
  assertNonEmpty(votes, "profileRowFromVotes requires at least one vote");
  const continuum = bodyWeightedMeanContinuum(votes);
  const { tier, withinPercent } = tierProgressFromContinuum(continuum);

  return {
    pattern,
    tier,
    tierLabel: SKILL_TIER_LABELS[tier],
    withinPercent,
    continuumPercent: Math.round(continuum * 100),
    exerciseIds: votes.map((vote) => vote.exerciseId),
  };
}

function bodyWeightedMeanContinuum(votes: readonly ProfileVote[]): number {
  let sum = 0;
  let weight = 0;
  for (const vote of votes) {
    sum += vote.continuum * vote.weight;
    weight += vote.weight;
  }
  if (weight <= 0) {
    throw new Error(`bodyWeightedMeanContinuum requires positive total weight; got ${weight}`);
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
