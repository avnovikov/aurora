import { describe, expect, it } from "vitest";
import { useMemoryStorage } from "../helpers/storage";
import {
  EMPTY_PULSE_GAP_STATS,
  loadPulseGapStats,
  PULSE_GAP_MIN_SAMPLES,
  PULSE_GAP_NOISE_FLOOR_MS,
  pulseGapSampleStdDev,
  pulseShoutThresholdMs,
  recordAndSavePulseGap,
  recordPulseGap,
  type PulseGapStats,
} from "../../src/pulse/pulseGapStats";
import { PULSE_LOST_SHOUT_MS } from "../../src/voice/pulseAlert";

useMemoryStorage();

function statsFromGaps(...gapsMs: number[]): PulseGapStats {
  return gapsMs.reduce(
    (stats, gapMs) => recordPulseGap(stats, gapMs),
    EMPTY_PULSE_GAP_STATS,
  );
}

describe("recordPulseGap", () => {
  it("ignores gaps below the noise floor", () => {
    const next = recordPulseGap(EMPTY_PULSE_GAP_STATS, PULSE_GAP_NOISE_FLOOR_MS - 1);
    expect(next).toEqual(EMPTY_PULSE_GAP_STATS);
  });

  it("updates Welford mean and count", () => {
    const stats = statsFromGaps(10_000, 20_000);
    expect(stats.n).toBe(2);
    expect(stats.meanMs).toBe(15_000);
    expect(pulseGapSampleStdDev(stats)).toBeCloseTo(Math.sqrt(50_000_000), 5);
  });
});

describe("pulseShoutThresholdMs", () => {
  it("stays at 15s until enough samples", () => {
    const gaps = Array.from({ length: PULSE_GAP_MIN_SAMPLES - 1 }, () => 30_000);
    const stats = statsFromGaps(...gaps);
    expect(stats.n).toBe(PULSE_GAP_MIN_SAMPLES - 1);
    expect(pulseShoutThresholdMs(stats)).toBe(PULSE_LOST_SHOUT_MS);
  });

  it("keeps the 15s floor when mean+σ is below it", () => {
    // Five equal 10s coral-length gaps → mean 10s, σ 0 → still floor 15s
    const gaps = Array.from({ length: PULSE_GAP_MIN_SAMPLES }, () => 10_000);
    const stats = statsFromGaps(...gaps);
    expect(pulseShoutThresholdMs(stats)).toBe(PULSE_LOST_SHOUT_MS);
  });

  it("does not treat normal BPM cadence as a disconnect sample", () => {
    expect(recordPulseGap(EMPTY_PULSE_GAP_STATS, 1_000)).toEqual(EMPTY_PULSE_GAP_STATS);
  });

  it("raises above 15s when mean+σ exceeds the floor", () => {
    // mean 20s, σ 5s → 25s (construct via known Welford state)
    const stats: PulseGapStats = {
      version: 1,
      n: 5,
      meanMs: 20_000,
      m2: 100_000_000, // σ = sqrt(m2/(n-1)) = sqrt(25e6) = 5000
    };
    expect(pulseGapSampleStdDev(stats)).toBeCloseTo(5_000, 5);
    expect(pulseShoutThresholdMs(stats)).toBe(25_000);
  });
});

describe("recordAndSavePulseGap", () => {
  it("persists recovered gaps across load", () => {
    recordAndSavePulseGap(12_000);
    recordAndSavePulseGap(18_000);
    const loaded = loadPulseGapStats();
    expect(loaded.n).toBe(2);
    expect(loaded.meanMs).toBe(15_000);
  });
});
