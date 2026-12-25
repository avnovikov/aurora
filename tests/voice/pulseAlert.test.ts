import { describe, expect, it } from "vitest";
import {
  PULSE_LOST_SHOUT_MS,
  PULSE_LOST_UI_MS,
  shouldShowPulseLost,
  shouldShoutPulseLost,
  type PulseWatchState,
} from "../../src/voice/pulseAlert";

function pulseState(overrides: Partial<PulseWatchState> = {}): PulseWatchState {
  return {
    connected: true,
    lastValidAtMs: 1000,
    lastShoutAtMs: null,
    shoutedThisSet: false,
    ...overrides,
  };
}

const LAST_VALID_AT = 10_000;

describe("shouldShowPulseLost", () => {
  it("does not mark lost when disconnected or never read", () => {
    expect(shouldShowPulseLost(pulseState({ connected: false }), 10_000)).toBe(
      false,
    );
    expect(
      shouldShowPulseLost(pulseState({ lastValidAtMs: null }), 10_000),
    ).toBe(false);
  });

  it("waits five seconds of silence before coral lost styling", () => {
    const state = pulseState({ lastValidAtMs: LAST_VALID_AT });

    expect(shouldShowPulseLost(state, LAST_VALID_AT + PULSE_LOST_UI_MS - 1)).toBe(
      false,
    );
    expect(shouldShowPulseLost(state, LAST_VALID_AT + PULSE_LOST_UI_MS)).toBe(
      true,
    );
  });
});

describe("shouldShoutPulseLost", () => {
  it("does not shout when the watch is disconnected or has no valid pulse", () => {
    expect(shouldShoutPulseLost(pulseState({ connected: false }), 10_000)).toBe(
      false,
    );
    expect(
      shouldShoutPulseLost(pulseState({ lastValidAtMs: null }), 10_000),
    ).toBe(false);
  });

  it("waits fifteen seconds of silence before the first shout", () => {
    const state = pulseState({ lastValidAtMs: LAST_VALID_AT });

    expect(
      shouldShoutPulseLost(state, LAST_VALID_AT + PULSE_LOST_SHOUT_MS - 1),
    ).toBe(false);
    expect(shouldShoutPulseLost(state, LAST_VALID_AT + PULSE_LOST_SHOUT_MS)).toBe(
      true,
    );
  });

  it("keeps coral available before the voice fires", () => {
    const state = pulseState({ lastValidAtMs: LAST_VALID_AT });
    const midGap = LAST_VALID_AT + PULSE_LOST_UI_MS + 3_000;

    expect(shouldShowPulseLost(state, midGap)).toBe(true);
    expect(shouldShoutPulseLost(state, midGap)).toBe(false);
  });

  it("does not shout again in the same set even after the old repeat window", () => {
    const state = pulseState({
      lastValidAtMs: LAST_VALID_AT,
      lastShoutAtMs: LAST_VALID_AT + PULSE_LOST_SHOUT_MS,
      shoutedThisSet: true,
    });
    expect(
      shouldShoutPulseLost(state, LAST_VALID_AT + PULSE_LOST_SHOUT_MS + 60_000),
    ).toBe(false);
  });

  it("can shout again after the set latch is cleared", () => {
    const state = pulseState({
      lastValidAtMs: LAST_VALID_AT,
      shoutedThisSet: false,
    });
    expect(shouldShoutPulseLost(state, LAST_VALID_AT + PULSE_LOST_SHOUT_MS)).toBe(
      true,
    );
  });

  it("respects an adaptive threshold above the 15s floor", () => {
    const state = pulseState({ lastValidAtMs: LAST_VALID_AT });
    expect(shouldShoutPulseLost(state, LAST_VALID_AT + 20_000, 25_000)).toBe(
      false,
    );
    expect(shouldShoutPulseLost(state, LAST_VALID_AT + 25_000, 25_000)).toBe(
      true,
    );
  });

  it("never shouts earlier than the 15s floor even if threshold is lower", () => {
    const state = pulseState({ lastValidAtMs: LAST_VALID_AT });
    expect(shouldShoutPulseLost(state, LAST_VALID_AT + 10_000, 8_000)).toBe(
      false,
    );
    expect(shouldShoutPulseLost(state, LAST_VALID_AT + 15_000, 8_000)).toBe(
      true,
    );
  });
});
