import type { HistoryEntry } from "../domain/program";
import { inferTierFromBest } from "../domain/skillTier";
import type { Exercise, ExerciseMemory, Pattern } from "../domain/types";
import { emptyMemory } from "../session/history";
import { buildLevelProfile, type PatternProfileRow } from "./levelProfile";
import type { CollectProfileVotesInput } from "./profileVotes";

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
  let best: string | undefined;
  for (const entry of input.history) {
    for (const set of entry.sets ?? []) {
      if (!wanted.has(set.exerciseId)) {
        continue;
      }
      const key = dayKeyOf(new Date(set.loggedAt));
      if (key >= input.beforeDayKey) {
        continue;
      }
      if (!best || key > best) {
        best = key;
      }
    }
  }
  return best;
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
 * Per-pattern withinPercent change since the previous training day.
 * Omits patterns with no prior day or a zero delta.
 */
export function profileDayDeltas(
  input: ProfileDayDeltasInput,
): Partial<Record<Pattern, number>> {
  const dayKeyOf = input.dayKeyOf ?? localDayKey;
  const endOfDay = input.endOfDay ?? endOfLocalDay;
  const todayKey = dayKeyOf(input.now ?? new Date());
  const deltas: Partial<Record<Pattern, number>> = {};

  const day = { todayKey, dayKeyOf, endOfDay };
  for (const row of input.currentRows) {
    const delta = nonZeroDayDelta(row, input, day);
    if (delta !== undefined) {
      deltas[row.pattern] = delta;
    }
  }
  return deltas;
}

function nonZeroDayDelta(
  row: PatternProfileRow,
  input: ProfileDayDeltasInput,
  day: {
    todayKey: string;
    dayKeyOf: DayKeyFn;
    endOfDay: (dayKey: string) => Date;
  },
): number | undefined {
  const priorDay = previousTrainingDayKey({
    history: input.history,
    exerciseIds: row.exerciseIds,
    beforeDayKey: day.todayKey,
    dayKeyOf: day.dayKeyOf,
  });
  if (!priorDay) {
    return undefined;
  }
  const prior = buildLevelProfile({
    graph: input.graph,
    memories: memoriesAsOfDay({
      history: input.history,
      dayKey: priorDay,
      dayKeyOf: day.dayKeyOf,
      graph: input.graph,
    }),
    now: day.endOfDay(priorDay),
    index: input.index,
  }).rows.find((candidate) => candidate.pattern === row.pattern);
  if (!prior) {
    return undefined;
  }
  const delta = row.withinPercent - prior.withinPercent;
  return delta === 0 ? undefined : delta;
}

/** Attach non-zero day deltas onto profile rows. */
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
