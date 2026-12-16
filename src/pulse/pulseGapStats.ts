import { createKeyValueStore, readJson } from "../storage/keyValueStore";
import { PULSE_GAP_KEY } from "../storage/storageKeys";
import { PULSE_LOST_SHOUT_MS, PULSE_LOST_UI_MS } from "../voice/pulseAlert";

/**
 * Only silences long enough for coral count as disconnect samples.
 * Shorter intervals are normal BPM cadence (~1s), not lost-strap gaps.
 */
export const PULSE_GAP_NOISE_FLOOR_MS = PULSE_LOST_UI_MS;

/** Need this many recovered gaps before mean+σ may raise the shout floor. */
export const PULSE_GAP_MIN_SAMPLES = 5;

export interface PulseGapStats {
  readonly version: 1;
  readonly n: number;
  readonly meanMs: number;
  /** Welford M2 (sum of squared deviations from the mean). */
  readonly m2: number;
}

export const EMPTY_PULSE_GAP_STATS: PulseGapStats = {
  version: 1,
  n: 0,
  meanMs: 0,
  m2: 0,
};

const store = createKeyValueStore(PULSE_GAP_KEY);

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function assertGapMs(gapMs: number): void {
  if (!Number.isFinite(gapMs) || gapMs < 0) {
    throw new Error(`pulse gap must be a non-negative finite number; got ${gapMs}`);
  }
}

function parseStats(raw: unknown): PulseGapStats {
  if (!raw || typeof raw !== "object") {
    return EMPTY_PULSE_GAP_STATS;
  }
  const row = raw as Partial<PulseGapStats>;
  if (
    row.version !== 1 ||
    !isFiniteNonNegative(row.n) ||
    !isFiniteNonNegative(row.meanMs) ||
    !isFiniteNonNegative(row.m2)
  ) {
    return EMPTY_PULSE_GAP_STATS;
  }
  return {
    version: 1,
    n: Math.floor(row.n),
    meanMs: row.meanMs,
    m2: row.m2,
  };
}

export function loadPulseGapStats(): PulseGapStats {
  return parseStats(readJson(store, EMPTY_PULSE_GAP_STATS));
}

export function savePulseGapStats(stats: PulseGapStats): void {
  store.write(JSON.stringify(stats));
}

/** Welford online update for one recovered silence gap. */
export function recordPulseGap(stats: PulseGapStats, gapMs: number): PulseGapStats {
  assertGapMs(gapMs);
  if (gapMs < PULSE_GAP_NOISE_FLOOR_MS) {
    return stats;
  }
  const n = stats.n + 1;
  const delta = gapMs - stats.meanMs;
  const meanMs = stats.meanMs + delta / n;
  const delta2 = gapMs - meanMs;
  return {
    version: 1,
    n,
    meanMs,
    m2: stats.m2 + delta * delta2,
  };
}

/** Sample standard deviation; 0 when n < 2. */
export function pulseGapSampleStdDev(stats: PulseGapStats): number {
  if (stats.n < 2) {
    return 0;
  }
  return Math.sqrt(stats.m2 / (stats.n - 1));
}

/**
 * Shout silence threshold: 15s until enough samples, then max(15s, mean+1σ).
 */
export function pulseShoutThresholdMs(stats: PulseGapStats): number {
  if (stats.n < PULSE_GAP_MIN_SAMPLES) {
    return PULSE_LOST_SHOUT_MS;
  }
  return Math.max(PULSE_LOST_SHOUT_MS, stats.meanMs + pulseGapSampleStdDev(stats));
}

/** Record a recovered gap and persist when the sample is kept. */
export function recordAndSavePulseGap(gapMs: number): PulseGapStats {
  const current = loadPulseGapStats();
  const updated = recordPulseGap(current, gapMs);
  if (updated !== current) {
    savePulseGapStats(updated);
  }
  return updated;
}
