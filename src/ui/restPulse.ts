import type { HeartRateZone } from "../pulse/hrZones";
import { GET_READY_AT_SECONDS_LEFT, REST_ADD_SECONDS } from "../voice/restCue";

export { REST_ADD_SECONDS };

const RESTED_ZONES = new Set<HeartRateZone>(["very_light", "light"]);

export interface RestedOfferInput {
  zone: HeartRateZone | null;
  secondsLeft: number;
  alreadyAsked: boolean;
}

function isRestedZone(zone: HeartRateZone | null): boolean {
  return zone !== null && RESTED_ZONES.has(zone);
}

/**
 * One offer to start early, in Polar very light or light.
 * The last 10 seconds belong to Get ready.
 */
export function shouldOfferRestedGoOn(input: RestedOfferInput): boolean {
  if (input.alreadyAsked) {
    return false;
  }
  if (input.secondsLeft <= GET_READY_AT_SECONDS_LEFT) {
    return false;
  }
  return isRestedZone(input.zone);
}

/** True when expiry should add another 30 seconds instead of starting the next set. */
export function shouldAddRest(zone: HeartRateZone | null): boolean {
  if (zone === null) {
    return false;
  }
  return !isRestedZone(zone);
}
