import { doodleFor } from "../data/doodles";
import { EXERCISE_GRAPH } from "../data/exerciseGraph";
import type { SeedExercise } from "../data/seed";
import {
  WARMUP_STATION_BY_ID,
  WARMUP_STATIONS,
  type WarmupStation,
} from "../data/warmupStations";
import { chooseSuitableExercise } from "../safety/suitableExercise";
import {
  expandWarmupStations,
  splitConsecutiveStationRepeats,
  warmupStepExerciseId,
  withWarmupGaps,
  type WarmupStep,
} from "./warmupPlan";

/** Extra filters when resolving a warm-up template into concrete stations. */
export interface ResolveWarmupOptions {
  /** Permanent "Not for me" exclusions. */
  excluded?: readonly string[];
  /** Today's work-slot moves: substitute rather than repeat in the warm-up (#385). */
  avoidExerciseIds?: readonly string[];
  catalogue?: readonly WarmupStation[];
}

/**
 * Replace excluded / work-overlapping warm-up stations with similar ones (same
 * RAMP phase first, then the work exclusion ladder). Drop a station when
 * nothing fits; keep the warm-up non-empty when the catalogue still has a
 * usable Raise.
 */
export function resolveWarmupStations(
  stations: readonly WarmupStation[],
  options: ResolveWarmupOptions = {},
): WarmupStation[] {
  if (stations.length === 0) {
    return [];
  }
  const excluded = options.excluded ?? [];
  const avoidExerciseIds = options.avoidExerciseIds ?? [];
  const catalogue = options.catalogue ?? WARMUP_STATIONS;
  const skipIds = new Set([...excluded, ...avoidExerciseIds]);
  if (skipIds.size === 0) {
    return [...stations];
  }

  const resolved: WarmupStation[] = [];
  for (let index = 0; index < stations.length; index += 1) {
    const slot = stations[index]!;
    if (!skipIds.has(slot.exerciseId)) {
      resolved.push(slot);
      continue;
    }
    const replacement = substituteFor(
      slot,
      blockedExerciseIds(stations, index, resolved, skipIds),
      excluded,
      catalogue,
    );
    if (replacement) {
      resolved.push(replacement);
    }
  }

  return ensureNonEmpty(resolved, skipIds, catalogue);
}

/**
 * After "Not for me" mid warm-up: keep the current step, rewrite the rest.
 * The warm-up may get shorter; that is fine.
 */
export function rewriteWarmupStepsAfterExclude(
  steps: readonly WarmupStep[],
  currentIndex: number,
  excluded: readonly string[],
): WarmupStep[] {
  if (currentIndex < -1 || currentIndex >= steps.length) {
    throw new Error(
      `currentIndex must be in [-1, ${steps.length - 1}]; got ${currentIndex}`,
    );
  }
  const head = steps.slice(0, currentIndex + 1);
  const tailSource = steps.slice(currentIndex + 1);
  if (tailSource.length === 0) {
    return withWarmupGaps(head);
  }
  const rebuiltTail = rebuildWarmupTail(head, tailSource, excluded);
  return withWarmupGaps([...head, ...splitConsecutiveStationRepeats(rebuiltTail)]);
}

function exerciseIdOfGroup(group: readonly WarmupStep[]): string {
  const first = group[0];
  if (!first) {
    throw new Error("Warm-up exercise group must contain at least one step");
  }
  return warmupStepExerciseId(first);
}

/** Remaining steps of one exercise, even when rounds were split apart. */
function groupStepsByExercise(steps: readonly WarmupStep[]): WarmupStep[][] {
  const order: string[] = [];
  const grouped = new Map<string, WarmupStep[]>();
  for (const step of steps) {
    const exerciseId = warmupStepExerciseId(step);
    const existing = grouped.get(exerciseId);
    if (existing) {
      existing.push(step);
      continue;
    }
    order.push(exerciseId);
    grouped.set(exerciseId, [step]);
  }
  return order.map((exerciseId) => grouped.get(exerciseId)!);
}

function rebuildWarmupTail(
  head: readonly WarmupStep[],
  tailSource: readonly WarmupStep[],
  excluded: readonly string[],
): WarmupStep[] {
  const excludedIds = new Set(excluded);
  const used = new Set(head.map(warmupStepExerciseId));
  const groups = groupStepsByExercise(tailSource);
  const rebuilt: WarmupStep[] = [];
  for (let index = 0; index < groups.length; index += 1) {
    const group = groups[index]!;
    const first = group[0];
    const exerciseId = exerciseIdOfGroup(group);
    if (!excludedIds.has(exerciseId)) {
      used.add(exerciseId);
      rebuilt.push(...group);
      continue;
    }
    if (!first) {
      throw new Error("Warm-up exercise group must contain at least one step");
    }
    const upcoming = groups.slice(index + 1).map((next) => exerciseIdOfGroup(next));
    const blocked = new Set([...used, ...excludedIds, ...upcoming]);
    const replacement = substituteFor(
      stationFromStep(first),
      blocked,
      excluded,
      WARMUP_STATIONS,
    );
    if (!replacement) {
      continue;
    }
    used.add(replacement.exerciseId);
    rebuilt.push(...expandWarmupStations([replacement]));
  }
  return rebuilt;
}

/** Exercises already picked or still ahead in the template (do not steal them). */
function blockedExerciseIds(
  stations: readonly WarmupStation[],
  index: number,
  resolved: readonly WarmupStation[],
  skipIds: ReadonlySet<string>,
): ReadonlySet<string> {
  const blocked = new Set(skipIds);
  for (const station of resolved) {
    blocked.add(station.exerciseId);
  }
  for (let ahead = index + 1; ahead < stations.length; ahead += 1) {
    blocked.add(stations[ahead]!.exerciseId);
  }
  return blocked;
}

function stationFromStep(step: WarmupStep): WarmupStation {
  const exerciseId = warmupStepExerciseId(step);
  const known = WARMUP_STATION_BY_ID[step.stationId];
  if (known && known.exerciseId === exerciseId) {
    return {
      ...known,
      holdSeconds: step.holdSeconds,
      name: step.name,
      cues: [...step.cues],
      extraCues: [...(step.extraCues ?? known.extraCues)],
      doodlePath: step.doodlePath,
      perSide: step.perSide === true,
      phase: step.phase ?? known.phase,
      source: step.source ?? known.source,
    };
  }
  return {
    id: step.stationId,
    exerciseId,
    name: step.name,
    phase: step.phase ?? "mobilise",
    regions: [step.region],
    holdSeconds: step.holdSeconds,
    source: step.source ?? "",
    difficulty: "beginner",
    doodlePath: step.doodlePath,
    cues: [...step.cues],
    extraCues: [...(step.extraCues ?? [])],
    perSide: step.perSide === true,
  };
}

function substituteFor(
  slot: WarmupStation,
  blocked: ReadonlySet<string>,
  excluded: readonly string[],
  catalogue: readonly WarmupStation[],
): WarmupStation | null {
  const samePhase = catalogue.find(
    (candidate) =>
      candidate.phase === slot.phase && !blocked.has(candidate.exerciseId),
  );
  if (samePhase) {
    return takeSlotDose(samePhase, slot);
  }

  const exercise = EXERCISE_GRAPH[slot.exerciseId];
  if (!exercise) {
    return null;
  }
  const care = chooseSuitableExercise(exercise, [], undefined, excluded);
  // chooseSuitableExercise returns the original when nothing swaps; blocked
  // already includes excluded ids, so a blocked pick is unusable.
  if (!care.swappedFrom || blocked.has(care.id)) {
    return null;
  }
  const fromCatalogue = catalogue.find((candidate) => candidate.exerciseId === care.id);
  if (fromCatalogue) {
    return takeSlotDose(fromCatalogue, slot);
  }
  const chosen = EXERCISE_GRAPH[care.id];
  return chosen ? stationFromExercise(chosen, slot) : null;
}

/** Keep the template slot's dose; take the substitute's move identity. */
function takeSlotDose(from: WarmupStation, slot: WarmupStation): WarmupStation {
  return {
    ...from,
    holdSeconds: slot.holdSeconds,
    prescription: slot.prescription,
    phase: slot.phase,
  };
}

function stationFromExercise(exercise: SeedExercise, slot: WarmupStation): WarmupStation {
  return {
    id: exercise.id,
    exerciseId: exercise.id,
    name: exercise.name,
    phase: slot.phase,
    regions: slot.regions,
    holdSeconds: slot.holdSeconds,
    source: slot.source,
    difficulty: slot.difficulty,
    doodlePath: doodleFor(exercise.id, exercise.doodlePath),
    cues: [...exercise.cues],
    extraCues: [],
    perSide: slot.perSide,
    prescription: slot.prescription,
  };
}

function ensureNonEmpty(
  resolved: WarmupStation[],
  skipIds: ReadonlySet<string>,
  catalogue: readonly WarmupStation[],
): WarmupStation[] {
  if (resolved.length > 0) {
    return resolved;
  }
  const raise = catalogue.find(
    (station) => station.phase === "raise" && !skipIds.has(station.exerciseId),
  );
  if (raise) {
    return [raise];
  }
  const any = catalogue.find((station) => !skipIds.has(station.exerciseId));
  return any ? [any] : [];
}
