import {
  PULSE_LOST_SHOUT_MS,
  type PulseWatchState,
} from "../voice/pulseAlert";

export const INITIAL_PULSE: PulseWatchState = {
  connected: false,
  lastValidAtMs: null,
  lastShoutAtMs: null,
  shoutedThisSet: false,
};

export function pulseConnectedAt(
  previous: PulseWatchState,
  nowMs: number,
): PulseWatchState {
  return {
    ...previous,
    connected: true,
    lastValidAtMs: nowMs,
  };
}

export function pulseDisconnected(previous: PulseWatchState): PulseWatchState {
  return {
    ...previous,
    connected: false,
    lastValidAtMs: null,
  };
}

/** Clear the once-per-set shout latch (new set, or BPM recovery off-work). */
export function clearPulseShoutLatch(previous: PulseWatchState): PulseWatchState {
  if (!previous.shoutedThisSet) {
    return previous;
  }
  return { ...previous, shoutedThisSet: false };
}

export function markPulseShouted(
  previous: PulseWatchState,
  nowMs: number,
): PulseWatchState {
  return {
    ...previous,
    lastShoutAtMs: nowMs,
    shoutedThisSet: true,
  };
}

/** Past the shout threshold so the sim button fires the coach line. */
const PULSE_LOST_SIM_SILENCE_MS = PULSE_LOST_SHOUT_MS + 1_000;

/** Simulator: treat the strap as connected but silent long enough to shout. */
export function pulseLostSim(nowMs: number): PulseWatchState {
  return {
    connected: true,
    lastValidAtMs: nowMs - PULSE_LOST_SIM_SILENCE_MS,
    lastShoutAtMs: null,
    shoutedThisSet: false,
  };
}
