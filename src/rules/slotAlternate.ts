import { EXERCISE_GRAPH, AUTO_PICK_EXERCISES, sourceRank } from "../data/exerciseGraph";
import { placeOnLadder } from "../data/enrich/ladder";
import type { SeedExercise } from "../data/seed";
import type { TemplateSlot } from "../domain/program";
import { tierIndex } from "../domain/skillTier";
import type { Pattern } from "../domain/types";

/** Another plannable move for this slot that is not already used today. */
export function findSlotAlternate(
  slot: Pick<TemplateSlot, "pattern" | "exerciseId">,
  usedToday: ReadonlySet<string>,
): SeedExercise | null {
  for (const pool of candidateTiers(slot.pattern, slot.exerciseId)) {
    const unused = pool.find((exercise) => !usedToday.has(exercise.id));
    if (unused) {
      return unused;
    }
  }
  return null;
}

/** Same level or one step easier — a swap never makes the day harder. */
function levelGap(candidate: SeedExercise, preferred: SeedExercise | undefined): number | null {
  if (!preferred?.difficulty || !candidate.difficulty) {
    return 0;
  }
  const gap = tierIndex(preferred.difficulty) - tierIndex(candidate.difficulty);
  return gap === 0 || gap === 1 ? gap : null;
}

function familyOf(exercise: SeedExercise | undefined): string | undefined {
  return exercise ? placeOnLadder(exercise.name)?.family.id : undefined;
}

/**
 * Alternates from the whole plannable Library: same movement family, then
 * same pattern, then same training region, then any work move — each pool
 * limited to the same level or one easier, curated sources first.
 */
function candidateTiers(pattern: Pattern, preferredId: string): SeedExercise[][] {
  const preferred = EXERCISE_GRAPH[preferredId];
  const family = familyOf(preferred);
  const regionHint = preferred?.regions.find((region) => region !== "general");
  const work = AUTO_PICK_EXERCISES.filter(
    (exercise) => exercise.id !== preferredId && levelGap(exercise, preferred) !== null,
  );
  const ordered = (pool: SeedExercise[]): SeedExercise[] =>
    [...pool].sort(
      (a, b) =>
        (levelGap(a, preferred) ?? 0) - (levelGap(b, preferred) ?? 0) ||
        sourceRank(a.id) - sourceRank(b.id) ||
        a.id.localeCompare(b.id),
    );
  const sameFamily = family ? work.filter((exercise) => familyOf(exercise) === family) : [];
  const samePattern = work.filter((exercise) => exercise.pattern === pattern);
  const sameRegion = regionHint
    ? work.filter((exercise) => exercise.regions.includes(regionHint))
    : [];
  return [ordered(sameFamily), ordered(samePattern), ordered(sameRegion), ordered(work)];
}
