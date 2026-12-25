import { speakCoachLine } from "./coachVoice";

export const PULSE_NOT_READABLE = "Pulse not readable, mate.";

export interface PulseWatchState {
  connected: boolean;
  lastValidAtMs: number | null;
  lastShoutAtMs: number | null;
  /** True after a pulse-lost shout in this work set (or until BPM returns off-work). */
  shoutedThisSet: boolean;
}

/** Coral on the session bar after this much silence. */
export const PULSE_LOST_UI_MS = 5_000;
/** Minimum shout silence; adaptive threshold never goes below this. */
export const PULSE_LOST_SHOUT_MS = 15_000;

function isSilentFor(
  state: PulseWatchState,
  nowMs: number,
  silenceMs: number,
): boolean {
  if (!state.connected || state.lastValidAtMs === null) {
    return false;
  }
  return nowMs - state.lastValidAtMs >= silenceMs;
}

/** True when the strap has been silent long enough for the coral lost style. */
export function shouldShowPulseLost(
  state: PulseWatchState,
  nowMs: number,
): boolean {
  return isSilentFor(state, nowMs, PULSE_LOST_UI_MS);
}

/**
 * Shout when silence ≥ threshold and this set/segment has not shouted yet.
 * `thresholdMs` defaults to the 15s floor (cold start / tests).
 * Callers may pass a lower value; the 15s floor still applies.
 */
export function shouldShoutPulseLost(
  state: PulseWatchState,
  nowMs: number,
  thresholdMs: number = PULSE_LOST_SHOUT_MS,
): boolean {
  if (state.shoutedThisSet) {
    return false;
  }
  return isSilentFor(state, nowMs, Math.max(thresholdMs, PULSE_LOST_SHOUT_MS));
}

export function shoutPulseNotReadable(): void {
  void speakCoachLine("pulse_not_readable", { louder: true });
}
