import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startWorkHold } from "../../src/ui/sessionWorkHold";
import type { ViewState } from "../../src/ui/sessionTypes";

const speakExactLine = vi.fn(async () => undefined);

vi.mock("../../src/voice/coachVoice", () => ({
  speakExactLine: (...args: unknown[]) => speakExactLine(...args),
}));

function blankState(): ViewState {
  return {
    phase: "work",
    warmupIndex: 0,
    workIndex: 0,
    setIndex: 1,
    cooldownIndex: 0,
    cooldownLeadIn: false,
    restLeft: 0,
    holdLeft: 0,
    holdLiveSeconds: 0,
    holdClockStopped: false,
    stationPaused: false,
    holdLiveSeconds: 0,
    holdClockStopped: false,
    stationPaused: false,
    sideSwitchLeft: 0,
    workState: null,
    log: { entries: [] },
    bpm: null,
    pulse: { connected: false, lastValidAtMs: null, lastShoutAtMs: null },
    pulseStatus: null,
    startedAtMs: Date.now(),
    plannedTotalSeconds: 0,
    addWeightKg: 0,
  };
}

function fakeRoot(): {
  root: HTMLElement;
  left: { textContent: string };
} {
  const left = { textContent: "" };
  const root = {
    querySelector(selector: string) {
      if (selector === "[data-work-hold-left]") {
        return left;
      }
      if (selector === "[data-hold-cue]") {
        return { textContent: "" };
      }
      return null;
    },
  } as unknown as HTMLElement;
  return { root, left };
}

describe("startWorkHold", () => {
  beforeEach(() => {
    vi.stubGlobal("window", globalThis);
    vi.useFakeTimers();
    speakExactLine.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("counts down, speaks hold_done at 0, then counts up without completing", () => {
    const { root, left } = fakeRoot();
    const state = blankState();
    startWorkHold(root, state, 6);

    expect(left.textContent).toBe("6");
    expect(state.holdLeft).toBe(6);

    vi.advanceTimersByTime(6000);
    expect(speakExactLine.mock.calls.some((call) => call[0]?.id === "five")).toBe(true);
    expect(speakExactLine.mock.calls.some((call) => call[0]?.id === "hold_done")).toBe(
      true,
    );
    expect(left.textContent).toBe("6");
    expect(state.holdLeft).toBe(0);

    vi.advanceTimersByTime(2000);
    expect(left.textContent).toBe("8");
    expect(state.holdLiveSeconds).toBe(8);
  });

  it("stop freezes and returns elapsed seconds held", () => {
    const { root, left } = fakeRoot();
    const state = blankState();
    const handle = startWorkHold(root, state, 30);
    vi.advanceTimersByTime(20_000);
    const held = handle.stop();
    expect(held).toBe(20);
    expect(left.textContent).toBe("20");
    expect(handle.isStopped()).toBe(true);

    vi.advanceTimersByTime(10_000);
    expect(left.textContent).toBe("20");
    expect(handle.elapsedSeconds()).toBe(20);
  });

  it("clear stops the clock without further cues", () => {
    const { root } = fakeRoot();
    const handle = startWorkHold(root, blankState(), 12);
    handle.clear();
    vi.advanceTimersByTime(12_000);
    expect(speakExactLine).not.toHaveBeenCalled();
  });
});
