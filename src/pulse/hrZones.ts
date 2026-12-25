/** Five Polar sport zones as a percent of max heart rate. */

export const HEART_RATE_ZONES = [
  "very_light",
  "light",
  "moderate",
  "hard",
  "maximum",
] as const;

export type HeartRateZone = (typeof HEART_RATE_ZONES)[number];

/** Lower edge of each band as a fraction of max heart rate. Below 0.6 is very light. */
const ZONE_LOWER_EDGE: readonly { zone: HeartRateZone; from: number }[] = [
  { zone: "maximum", from: 0.9 },
  { zone: "hard", from: 0.8 },
  { zone: "moderate", from: 0.7 },
  { zone: "light", from: 0.6 },
];

function assertFiniteBpm(bpm: number): void {
  if (!Number.isFinite(bpm)) {
    throw new Error(`bpm must be a finite number; got ${bpm}`);
  }
}

function requireMaxBpm(maxBpm: number): number {
  if (!Number.isFinite(maxBpm) || maxBpm <= 0) {
    throw new Error(`max heart rate must be a positive number; got ${maxBpm}`);
  }
  return maxBpm;
}

function zoneForFraction(fraction: number): HeartRateZone {
  for (const band of ZONE_LOWER_EDGE) {
    if (fraction >= band.from) {
      return band.zone;
    }
  }
  return "very_light";
}

/** Band for a live pulse as a Polar percent of max heart rate. */
export function heartRateZone(bpm: number, maxBpm: number): HeartRateZone {
  assertFiniteBpm(bpm);
  return zoneForFraction(bpm / requireMaxBpm(maxBpm));
}
