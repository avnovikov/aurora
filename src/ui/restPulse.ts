import type { HeartRateZone } from "../pulse/hrZones";
import { GET_READY_AT_SECONDS_LEFT, REST_ADD_SECONDS } from "../voice/restCue";

export { REST_ADD_SECONDS };

const RESTED_ZONES = new Set<HeartRateZone>(["very_light", "light"]);
const THREE_QUARTERS = 0.75;

export interface RestedOfferInput {
  zone: HeartRateZone | null;
  secondsLeft: number;
  restDuration: number;
  alreadyAsked: boolean;
}

function isRestedZone(zone: HeartRateZone | null): boolean {
  return zone !== null && RESTED_ZONES.has(zone);
}

function elapsedSeconds(restDuration: number, secondsLeft: number): number {
  return restDuration - secondsLeft;
}

function hasElapsedThreeQuarters(restDuration: number, secondsLeft: number): boolean {
  return elapsedSeconds(restDuration, secondsLeft) >= THREE_QUARTERS * restDuration;
}

/**
 * One offer to start early, after 3/4 of this rest, in Polar very light or light.
 * The last 10 seconds belong to Get ready.
 */
export function shouldOfferRestedGoOn(input: RestedOfferInput): boolean {
  if (input.alreadyAsked) {
    return false;
  }
  if (input.secondsLeft <= GET_READY_AT_SECONDS_LEFT) {
    return false;
  }
  if (!hasElapsedThreeQuarters(input.restDuration, input.secondsLeft)) {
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
