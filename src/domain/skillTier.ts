import type { Exercise, ExerciseStandards, SkillTier } from "./types";

export const SKILL_TIERS: readonly SkillTier[] = [
  "novice",
  "beginner",
  "intermediate",
  "advanced",
  "elite",
] as const;

/** Position of a tier, 0 = novice … 4 = elite (for comparisons). */
export function tierIndex(tier: SkillTier): number {
  return SKILL_TIERS.indexOf(tier);
}

export function isAtLeastTier(tier: SkillTier, floor: SkillTier): boolean {
  return tierIndex(tier) >= tierIndex(floor);
}

export const SKILL_TIER_LABELS: Record<SkillTier, string> = {
  novice: "Novice",
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
  elite: "Elite",
};

/**
 * Plain-language meaning of each tier (#271). Mapped from population norms:
 * beginner ≈ 20–25th percentile, intermediate ≈ 50th, advanced ≈ 80th, elite ≈ 95th.
 */
export const SKILL_TIER_BLURBS: Record<SkillTier, string> = {
  novice: "Just starting — below a published beginner bar.",
  beginner: "Early solid form — about the lower quarter of published norms.",
  intermediate: "Typical trained level — around the middle of published norms.",
  advanced: "Strong for most people — around the top fifth of published norms.",
  elite: "Rare strength — around the top few percent of published norms.",
};

/**
 * Highest tier whose standard the athlete’s best clean set meets.
 */
export function inferTierFromBest(
  bestReps: number,
  standards: ExerciseStandards,
): SkillTier {
  assertNonNegativeBest(bestReps);
  for (let i = SKILL_TIERS.length - 1; i >= 0; i -= 1) {
    const tier = SKILL_TIERS[i];
    if (bestReps >= standards[tier]) {
      return tier;
    }
  }
  return "novice";
}

export function nextSkillTier(tier: SkillTier): SkillTier | null {
  const index = SKILL_TIERS.indexOf(tier);
  if (index < 0 || index >= SKILL_TIERS.length - 1) {
    return null;
  }
  return SKILL_TIERS[index + 1];
}

function tierRank(tier: SkillTier): number {
  const index = SKILL_TIERS.indexOf(tier);
  if (index < 0) {
    throw new Error(`Unknown skill tier: ${tier}`);
  }
  return index;
}

export function maxTier(a: SkillTier, b: SkillTier): SkillTier {
  return tierRank(a) >= tierRank(b) ? a : b;
}

export function minTier(a: SkillTier, b: SkillTier): SkillTier {
  return tierRank(a) <= tierRank(b) ? a : b;
}

/** One tier lower, or null below novice. */
export function stepDown(tier: SkillTier): SkillTier | null {
  const index = tierRank(tier);
  return index === 0 ? null : SKILL_TIERS[index - 1];
}

export function standardsFor(exercise: Exercise): ExerciseStandards | null {
  return exercise.standards ?? null;
}

export function workingRepsForTier(
  standards: ExerciseStandards,
  tier: SkillTier,
  targetRir: number,
): number {
  if (targetRir < 0) {
    throw new Error(`targetRir must be non-negative; got ${targetRir}`);
  }
  return Math.max(1, standards[tier] - targetRir);
}

function assertNonNegativeBest(bestReps: number): void {
  if (!Number.isFinite(bestReps) || bestReps < 0) {
    throw new Error(`bestReps must be non-negative; got ${bestReps}`);
  }
}
