import { inferTierFromBest, standardsFor, tierIndex } from "../domain/skillTier";
import type { HistoryEntry } from "../domain/program";
import { familyOf, usableMembers, type StepContext } from "./ladderSteps";
import type { LadderSlotSpec } from "./recipes";

const RECENT_WORK_MS = 14 * 24 * 60 * 60 * 1000;

function isRecentStrengthSession(session: HistoryEntry, now: number): boolean {
  const date = Date.parse(session.completedAt);
  return date >= now - RECENT_WORK_MS && date <= now &&
    !session.templateId.startsWith("day_care_") && session.templateName !== "Joint care";
}

function sessionWork(session: HistoryEntry): [string, number][] {
  if (session.sets?.length) {
    return session.sets.filter((set) => set.completedReps > 0).map((set) => [set.exerciseId, 1]);
  }
  const ids = [...new Set(session.exerciseIds)];
  return ids.map((id) => [id, session.setCount / ids.length]);
}

function recentSetsByFamily(context: StepContext, now: number): Map<string, number> {
  const counts = new Map<string, number>();
  for (const session of context.history ?? []) {
    if (!isRecentStrengthSession(session, now)) {
      continue;
    }
    for (const [id, sets] of sessionWork(session)) {
      const family = familyOf(id, context);
      if (family && sets > 0) {
        counts.set(family, (counts.get(family) ?? 0) + sets);
      }
    }
  }
  return counts;
}

/** Pick a usable focus: no recent work first, then proven weakness and lower volume. */
export function focusLadder(
  specs: readonly LadderSlotSpec[],
  context: StepContext,
  now = Date.now(),
): LadderSlotSpec | undefined {
  const recent = recentSetsByFamily(context, now);
  return specs.flatMap((spec) => {
    const members = usableMembers(spec.family, context);
    if (!members.length) {
      return [];
    }
    const bestTier = members.reduce((best, { exercise }) => {
      const memory = context.memories[exercise.id];
      const standards = standardsFor(exercise);
      const logged = memory?.loggedTier;
      const fromBest = memory?.bestReps !== undefined && standards
        ? inferTierFromBest(memory.bestReps, standards)
        : undefined;
      return Math.max(best, logged ? tierIndex(logged) : -1, fromBest ? tierIndex(fromBest) : -1);
    }, -1);
    return [{ spec, sets: recent.get(spec.family) ?? 0, bestTier }];
  }).sort((a, b) =>
    Number(a.sets > 0) - Number(b.sets > 0) || a.bestTier - b.bestTier || a.sets - b.sets,
  )[0]?.spec;
}
