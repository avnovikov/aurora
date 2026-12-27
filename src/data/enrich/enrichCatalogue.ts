import { resolveExerciseTiming } from "../../domain/timing";
import { tierIndex } from "../../domain/skillTier";
import type { Difficulty, Pattern } from "../../domain/types";
import type { SeedExercise } from "../seed";
import { isSeedId } from "../sourceRank";
import { GOAL_PATH_ONLY } from "../goalPaths";
import { DESCRIPTION_SOURCES } from "../generated/descriptionSources";
import { DESCRIPTIONS } from "../generated/descriptions";
import { curatedEquipmentFor } from "../curatedEquipment";
import { doodleFor } from "../doodles";
import { loadedJointsFor } from "../jointLoads";
import { weightedIdByUnweightedId } from "../weightedCousins";
import { bandFamilyFor } from "./bandFamilies";
import { cautionsFor } from "./cautions";
import { linksFromPaths } from "./curatedLinks";
import { placeOnLadder, type LadderPlacement } from "./ladder";
import { pathPreviousBand, SKILL_LADDERS } from "./pathPrevious";
import { wireLadderProgressions, type Placed } from "./progressions";
import { standardsFor } from "./standards";

const DEFAULT_DIFFICULTY: Partial<Record<Pattern, Difficulty>> = {
  skill: "advanced",
  vertical_pull: "intermediate",
  vertical_push: "intermediate",
};

/** Families whose conditioning-pattern members still get tier standards. */
const CONDITIONING_WITH_STANDARDS = new Set(["plyo", "calf"]);

/** Optional gym kit — not assumed calisthenics gear; keep off skill ladders (#168). */
const GEAR_OFF_LADDER = new Set(["band", "dumbbell", "kettlebell"]);

function difficultyOf(exercise: SeedExercise, placement: LadderPlacement | undefined): Difficulty {
  if (placement) {
    return placement.tier;
  }
  const source = exercise.difficulty;
  if (source && source !== "novice") {
    return source;
  }
  return DEFAULT_DIFFICULTY[exercise.pattern] ?? "beginner";
}

function wantsStandards(exercise: SeedExercise, placement: LadderPlacement | undefined): boolean {
  if (exercise.standards || exercise.role === "warmup") {
    return false;
  }
  if (exercise.pattern === "mobility") {
    return GOAL_PATH_ONLY.has(exercise.id);
  }
  if (exercise.pattern === "conditioning") {
    return placement !== undefined && CONDITIONING_WITH_STANDARDS.has(placement.family.id);
  }
  return true;
}

function respectsDifficulty(
  from: Difficulty,
  target: Difficulty | undefined,
  direction: "easier" | "harder",
): boolean {
  if (!target) {
    return false;
  }
  const delta = tierIndex(target) - tierIndex(from);
  return direction === "easier" ? delta <= 0 : delta >= 0;
}

/**
 * Adds level, tier standards, ladder progressions and safety notes. Hand-set
 * values (seed links/standards, HF and NTC links) are never overwritten.
 */
export function enrichCatalogue(catalogue: SeedExercise[]): SeedExercise[] {
  const placements = new Map<string, LadderPlacement>();
  const placed: Placed[] = [];
  // Every exercise must have audited gear (#111); a missing entry throws here.
  const gear = new Map(catalogue.map((exercise) => [exercise.id, curatedEquipmentFor(exercise.id)]));
  for (const exercise of catalogue) {
    // Optional gym-kit moves stay off the ladders: nobody should be advanced or
    // regressed into a band/dumbbell move they cannot do. Bar/rings/parallettes
    // stay on ladders — those are assumed calisthenics kit.
    const requires = gear.get(exercise.id)!.requires;
    const placement = requires.some((item) => GEAR_OFF_LADDER.has(item))
      ? undefined
      : placeOnLadder(exercise.name);
    if (placement) {
      placements.set(exercise.id, placement);
      // Goal-path steps get their links from the path, and never become an ordinary move's next step.
      if (!GOAL_PATH_ONLY.has(exercise.id)) {
        placed.push({ exercise, placement });
      }
    }
  }
  const links = wireLadderProgressions(placed);
  const curated = linksFromPaths();
  const difficulties = new Map(
    catalogue.map((exercise) => [exercise.id, difficultyOf(exercise, placements.get(exercise.id))]),
  );

  const pickLink = (
    exercise: SeedExercise,
    difficulty: Difficulty,
    direction: "easier" | "harder",
  ): string | undefined => {
    const key = direction === "easier" ? "easierId" : "harderId";
    // Hand-curated seed chains are trusted; every other link must respect difficulty.
    if (isSeedId(exercise.id)) {
      return exercise[key] ?? links.get(exercise.id)?.[key];
    }
    // The goal path's order first (#443), then the source's own link, then the ladder.
    const candidates = [curated.get(exercise.id), exercise, links.get(exercise.id)].map((step) => step?.[key]);
    return candidates.find(
      (id) => id !== undefined && respectsDifficulty(difficulty, difficulties.get(id), direction),
    );
  };

  const nameToId = new Map(catalogue.map((exercise) => [exercise.name, exercise.id]));
  const weightedLinks = weightedIdByUnweightedId(nameToId);

  const withBands = catalogue.map((exercise) => {
    const placement = placements.get(exercise.id);
    const difficulty = difficulties.get(exercise.id) ?? "beginner";
    const cautions = cautionsFor(exercise, placement);
    const weightedId = weightedLinks[exercise.id];
    const enriched: SeedExercise = {
      ...exercise,
      joints: loadedJointsFor(exercise.id, exercise.joints),
      difficulty,
      easierId: pickLink(exercise, difficulty, "easier"),
      harderId: pickLink(exercise, difficulty, "harder"),
      ...(weightedId ? { weightedId } : {}),
    };
    if (cautions.length > 0) {
      enriched.cautions = cautions;
    }
    // Curated gear is the only source: anything set upstream is replaced.
    delete enriched.requires;
    delete enriched.orRequires;
    const { requires, orRequires } = gear.get(exercise.id)!;
    if (requires.length > 0) {
      enriched.requires = [...requires];
      if (orRequires?.length) {
        enriched.orRequires = orRequires.map((set) => [...set]);
      }
    }
    if (wantsStandards(exercise, placement)) {
      withStandards(enriched, difficulty, placement);
    }
    withFamilyBand(enriched);
    enriched.doodlePath = doodleFor(exercise.id, enriched.doodlePath);
    return withDescription(enriched);
  });
  return withPathPreviousBands(withBands, placements);
}

/** Every move reached from `start` through easier and harder links (cycle-safe). */
function chainOf(start: SeedExercise, byId: ReadonlyMap<string, SeedExercise>): SeedExercise[] {
  const seen = new Set<string>();
  const chain: SeedExercise[] = [];
  const walk = (id: string | undefined): void => {
    const step = id ? byId.get(id) : undefined;
    if (!step || seen.has(step.id)) {
      return;
    }
    seen.add(step.id);
    chain.push(step);
    walk(step.easierId);
    walk(step.harderId);
  };
  walk(start.id);
  return chain;
}

/**
 * User decision 8 (#262): a tierless move on a skill path (a skill ladder, or
 * a catalogue chain holding a skill-pattern move) takes the band of the
 * previous level on that path (`pathPreviousBand`), so the generator and the
 * planner dose it from that band like any other move. Moves that already
 * have a band are never touched; a move the guards exclude stays tierless.
 */
function withPathPreviousBands(
  catalogue: SeedExercise[],
  placements: ReadonlyMap<string, LadderPlacement>,
): SeedExercise[] {
  const byId = new Map(catalogue.map((exercise) => [exercise.id, exercise]));
  return catalogue.map((exercise) => {
    if (exercise.standardsSource?.kind !== "none") {
      return exercise;
    }
    const family = placements.get(exercise.id)?.family.id;
    const onSkillPath =
      (family !== undefined && SKILL_LADDERS.has(family)) ||
      chainOf(exercise, byId).some((step) => step.pattern === "skill");
    if (!onSkillPath) {
      return exercise;
    }
    const result = pathPreviousBand(exercise, byId);
    return "standards" in result
      ? { ...exercise, standards: result.standards, standardsSource: result.source }
      : exercise;
  });
}

/** Tier band and its source (#262); a tierless move gets the source only. */
function withStandards(
  enriched: SeedExercise,
  difficulty: Difficulty,
  placement: LadderPlacement | undefined,
): void {
  const { effort } = resolveExerciseTiming(enriched);
  const pick = standardsFor({ id: enriched.id, name: enriched.name, effort, difficulty, placement });
  if (pick.standards) {
    enriched.standards = pick.standards;
  }
  enriched.standardsSource = pick.source;
  enriched.effort = effort;
}

/**
 * An ordinary member of a band family takes the family's band over its own,
 * whatever the source (#262). A move without a band (tierless, warm-up,
 * mobility) is never a member.
 */
function withFamilyBand(enriched: SeedExercise): void {
  if (!enriched.standards) {
    return;
  }
  const effort = enriched.effort ?? resolveExerciseTiming(enriched).effort;
  const family = bandFamilyFor({ name: enriched.name, role: enriched.role, effort, difficulty: enriched.difficulty, pattern: enriched.pattern });
  if (family) {
    enriched.standards = family.standards;
    enriched.standardsSource = { kind: "family", label: family.label };
  }
}

/** Curated, merged description replaces raw source text when one exists. */
function withDescription(exercise: SeedExercise): SeedExercise {
  const curated = DESCRIPTIONS[exercise.id];
  const sources = DESCRIPTION_SOURCES[exercise.id];
  return {
    ...exercise,
    ...(sources?.length ? { sources } : {}),
    ...(curated
      ? {
          description: curated.summary,
          steps: curated.steps,
          cues: curated.cues,
          ...(curated.mistakes.length > 0 ? { mistakes: curated.mistakes } : {}),
        }
      : {}),
  };
}
