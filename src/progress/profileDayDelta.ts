import type { HistoryEntry } from "../domain/program";
import { inferTierFromBest } from "../domain/skillTier";
import type { Exercise, ExerciseMemory, Pattern } from "../domain/types";
import { emptyMemory } from "../session/history";
import { buildLevelProfile, type PatternProfileRow } from "./levelProfile";
import { countsForProfile, type CollectProfileVotesInput } from "./profileVotes";

/** YYYY-MM-DD from an instant. */
export type DayKeyFn = (instant: Date) => string;

/** Optional calendar-day helpers (device-local by default). */
export interface DayBoundOptions {
  dayKeyOf?: DayKeyFn;
  endOfDay?: (dayKey: string) => Date;
}

/** Device-local calendar day (Progress default). */
export function localDayKey(instant: Date): string {
  const year = instant.getFullYear();
  const month = String(instant.getMonth() + 1).padStart(2, "0");
  const day = String(instant.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** UTC calendar day — stable in tests. */
export function utcDayKey(instant: Date): string {
  return instant.toISOString().slice(0, 10);
}

export function endOfUtcDay(dayKey: string): Date {
  assertDayKey(dayKey);
  return new Date(`${dayKey}T23:59:59.999Z`);
}

export function endOfLocalDay(dayKey: string): Date {
  const { year, month, day } = parseDayKey(dayKey);
  return new Date(year, month - 1, day, 23, 59, 59, 999);
}

export interface PreviousTrainingDayInput {
  history: readonly HistoryEntry[];
  exerciseIds: readonly string[];
  /** Exclusive upper bound (usually today's day key). */
  beforeDayKey: string;
  dayKeyOf?: DayKeyFn;
}

/**
 * Latest calendar day strictly before `beforeDayKey` with a logged set on any
 * of `exerciseIds`. Empty days are skipped.
 */
export function previousTrainingDayKey(
  input: PreviousTrainingDayInput,
): string | undefined {
  const dayKeyOf = input.dayKeyOf ?? localDayKey;
  const wanted = new Set(input.exerciseIds);
  return maxLoggedDayKey(input.history, dayKeyOf, (set, key) => {
    return wanted.has(set.exerciseId) && key < input.beforeDayKey;
  });
}

export interface LatestTrainingDayInput {
  history: readonly HistoryEntry[];
  /** Inclusive upper bound (usually today's day key). */
  onOrBeforeDayKey: string;
  dayKeyOf?: DayKeyFn;
}

/**
 * Most recent calendar day on or before `onOrBeforeDayKey` with any logged set.
 */
export function latestTrainingDayKey(
  input: LatestTrainingDayInput,
): string | undefined {
  const dayKeyOf = input.dayKeyOf ?? localDayKey;
  return maxLoggedDayKey(input.history, dayKeyOf, (_set, key) => {
    return key <= input.onOrBeforeDayKey;
  });
}

/** True when History has a set on `dayKey` for a move that counts for this pattern. */
export function patternTrainedOnDay(input: {
  history: readonly HistoryEntry[];
  pattern: Pattern;
  dayKey: string;
  graph: Readonly<Record<string, Exercise>>;
  dayKeyOf?: DayKeyFn;
}): boolean {
  assertDayKey(input.dayKey);
  const dayKeyOf = input.dayKeyOf ?? localDayKey;
  return someHistorySet(input.history, (set) => {
    if (dayKeyOf(new Date(set.loggedAt)) !== input.dayKey) {
      return false;
    }
    return input.graph[set.exerciseId]?.pattern === input.pattern && countsForProfile(set.exerciseId);
  });
}

type HistorySet = { exerciseId: string; loggedAt: string; completedReps: number };

function maxLoggedDayKey(
  history: readonly HistoryEntry[],
  dayKeyOf: DayKeyFn,
  include: (set: HistorySet, dayKey: string) => boolean,
): string | undefined {
  let best: string | undefined;
  for (const entry of history) {
    for (const set of entry.sets ?? []) {
      const key = dayKeyOf(new Date(set.loggedAt));
      if (!include(set, key)) {
        continue;
      }
      if (!best || key > best) {
        best = key;
      }
    }
  }
  return best;
}

function someHistorySet(
  history: readonly HistoryEntry[],
  match: (set: HistorySet) => boolean,
): boolean {
  for (const entry of history) {
    for (const set of entry.sets ?? []) {
      if (match(set)) {
        return true;
      }
    }
  }
  return false;
}

export interface MemoriesAsOfDayInput {
  history: readonly HistoryEntry[];
  dayKey: string;
  dayKeyOf?: DayKeyFn;
  graph?: Readonly<Record<string, Exercise>>;
}

interface DayBests {
  bestReps: Map<string, number>;
  lastAt: Map<string, string>;
}

/**
 * Raise-only bestReps and lastSessionAt as of end of `dayKey` from History sets.
 */
export function memoriesAsOfDay(
  input: MemoriesAsOfDayInput,
): Record<string, ExerciseMemory> {
  assertDayKey(input.dayKey);
  const dayKeyOf = input.dayKeyOf ?? localDayKey;
  return memoriesFromDayBests(
    collectBestsThroughDay(input.history, input.dayKey, dayKeyOf),
    input.graph,
  );
}

function collectBestsThroughDay(
  history: readonly HistoryEntry[],
  dayKey: string,
  dayKeyOf: DayKeyFn,
): DayBests {
  const bests: DayBests = {
    bestReps: new Map(),
    lastAt: new Map(),
  };
  for (const entry of history) {
    for (const set of entry.sets ?? []) {
      recordSetIfOnOrBefore(set, dayKey, dayKeyOf, bests);
    }
  }
  return bests;
}

function recordSetIfOnOrBefore(
  set: { exerciseId: string; completedReps: number; loggedAt: string },
  dayKey: string,
  dayKeyOf: DayKeyFn,
  bests: DayBests,
): void {
  if (dayKeyOf(new Date(set.loggedAt)) > dayKey) {
    return;
  }
  const prevReps = bests.bestReps.get(set.exerciseId) ?? 0;
  if (set.completedReps > prevReps) {
    bests.bestReps.set(set.exerciseId, set.completedReps);
  }
  const prevAt = bests.lastAt.get(set.exerciseId);
  if (!prevAt || set.loggedAt > prevAt) {
    bests.lastAt.set(set.exerciseId, set.loggedAt);
  }
}

function memoriesFromDayBests(
  bests: DayBests,
  graph?: Readonly<Record<string, Exercise>>,
): Record<string, ExerciseMemory> {
  const memories: Record<string, ExerciseMemory> = {};
  for (const [exerciseId, reps] of bests.bestReps) {
    const at = bests.lastAt.get(exerciseId);
    if (!at) {
      throw new Error(`bestReps without lastSessionAt for ${exerciseId}`);
    }
    const standards = graph?.[exerciseId]?.standards;
    const loggedTier = standards ? inferTierFromBest(reps, standards) : undefined;
    memories[exerciseId] = {
      ...emptyMemory(exerciseId),
      bestReps: reps,
      lastSessionAt: at,
      sessionsAtStandard: 1,
      ...(loggedTier !== undefined ? { loggedTier } : {}),
    };
  }
  return memories;
}

export interface ProfileDayDeltasInput
  extends CollectProfileVotesInput, DayBoundOptions {
  history: readonly HistoryEntry[];
  currentRows: readonly PatternProfileRow[];
}

/**
 * Per-pattern continuumPercent gain since the previous training day (#389, #460).
 * Only patterns trained on the latest training day; omits zero / missing baselines.
 */
export function profileDayDeltas(
  input: ProfileDayDeltasInput,
): Partial<Record<Pattern, number>> {
  const dayKeyOf = input.dayKeyOf ?? localDayKey;
  const endOfDay = input.endOfDay ?? endOfLocalDay;
  const todayKey = dayKeyOf(input.now ?? new Date());
  const latestDay = latestTrainingDayKey({
    history: input.history,
    onOrBeforeDayKey: todayKey,
    dayKeyOf,
  });
  if (!latestDay) {
    return {};
  }

  const deltas: Partial<Record<Pattern, number>> = {};
  const day = { latestDay, dayKeyOf, endOfDay };
  for (const row of input.currentRows) {
    const delta = continuumGain(row, input, day);
    if (delta !== undefined) {
      deltas[row.pattern] = delta;
    }
  }
  return deltas;
}

function continuumGain(
  row: PatternProfileRow,
  input: ProfileDayDeltasInput,
  day: {
    latestDay: string;
    dayKeyOf: DayKeyFn;
    endOfDay: (dayKey: string) => Date;
  },
): number | undefined {
  if (
    !patternTrainedOnDay({
      history: input.history,
      pattern: row.pattern,
      dayKey: day.latestDay,
      graph: input.graph,
      dayKeyOf: day.dayKeyOf,
    })
  ) {
    return undefined;
  }
  const priorDay = previousTrainingDayKey({
    history: input.history,
    exerciseIds: row.exerciseIds,
    beforeDayKey: day.latestDay,
    dayKeyOf: day.dayKeyOf,
  });
  if (!priorDay) {
    return undefined;
  }
  // Both sides from History, so stored bests cannot pass for a change (#460).
  const prior = patternRowAsOf(row.pattern, priorDay, input, day);
  const latest = patternRowAsOf(row.pattern, day.latestDay, input, day);
  if (!prior || !latest) {
    return undefined;
  }
  const delta = latest.continuumPercent - prior.continuumPercent;
  // Bests only go up, so a lower score means another move now speaks for the pattern, not a loss (#460).
  return delta > 0 ? delta : undefined;
}

function patternRowAsOf(
  pattern: Pattern,
  dayKey: string,
  input: ProfileDayDeltasInput,
  day: {
    dayKeyOf: DayKeyFn;
    endOfDay: (dayKey: string) => Date;
  },
): PatternProfileRow | undefined {
  return buildLevelProfile({
    graph: input.graph,
    memories: memoriesAsOfDay({
      history: input.history,
      dayKey,
      dayKeyOf: day.dayKeyOf,
      graph: input.graph,
    }),
    history: input.history,
    dayKeyOf: day.dayKeyOf,
    maturityAsOfDayKey: dayKey,
    now: day.endOfDay(dayKey),
    index: input.index,
  }).rows.find((candidate) => candidate.pattern === pattern);
}

/** Attach the gains of the latest training day onto profile rows. */
export function withProfileDayDeltas(
  rows: readonly PatternProfileRow[],
  input: Omit<ProfileDayDeltasInput, "currentRows">,
): PatternProfileRow[] {
  if (input.history.length === 0 || rows.length === 0) {
    return [...rows];
  }
  const deltas = profileDayDeltas({ ...input, currentRows: rows });
  return rows.map((row) => {
    const deltaPercent = deltas[row.pattern];
    return deltaPercent === undefined ? row : { ...row, deltaPercent };
  });
}

function parseDayKey(dayKey: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey);
  if (!match) {
    throw new Error(`dayKey must be YYYY-MM-DD; got ${dayKey}`);
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

function assertDayKey(dayKey: string): void {
  parseDayKey(dayKey);
}
