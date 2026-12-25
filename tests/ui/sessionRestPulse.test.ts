/** @vitest-environment happy-dom */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REST_ADD_SECONDS } from "../../src/ui/restPulse";
import { startRestTimer } from "../../src/ui/sessionRest";
import type { ViewState } from "../../src/ui/sessionTypes";
import type { HeartRateZone } from "../../src/pulse/hrZones";
import { REST_EXTEND, REST_GO_ON } from "../../src/voice/lines";
import { GET_READY_AT_SECONDS_LEFT } from "../../src/voice/restCue";

const REST_60 = 60;
/** Seconds of a 60s rest until 15 remain (3/4 elapsed). */
const TO_THREE_QUARTERS_60 = 45;
const THREE_QUARTERS_LEFT_60 = 15;

const speakExactLine = vi.fn(async () => undefined);

vi.mock("../../src/voice/coachVoice", () => ({
  speakExactLine: (...args: unknown[]) => speakExactLine(...args),
}));

function spokenTexts(): string[] {
  return speakExactLine.mock.calls.map((call) => {
    const line = call[0] as { text?: string };
    return line.text ?? "";
  });
}

function countSpoken(text: string): number {
  return spokenTexts().filter((spoken) => spoken === text).length;
}

function countSpokenById(lineId: string): number {
  return speakExactLine.mock.calls.filter((call) => {
    const line = call[0] as { id?: string };
    return line.id === lineId;
  }).length;
}

function restRoot(): {
  root: HTMLElement;
  left: { textContent: string };
  cue: { textContent: string };
} {
  const left = { textContent: "" };
  const cue = { textContent: "" };
  const rootAttrs = new Set<string>();
  const root = {
    toggleAttribute(name: string, on: boolean) {
      if (on) {
        rootAttrs.add(name);
      } else {
        rootAttrs.delete(name);
      }
      return on;
    },
    hasAttribute(name: string) {
      return rootAttrs.has(name);
    },
    querySelectorAll() {
      return [];
    },
    querySelector(selector: string) {
      if (selector === "[data-rest-left]") {
        return left;
      }
      if (selector === "[data-rest-cue]") {
        return cue;
      }
      return null;
    },
  } as unknown as HTMLElement;
  return { root, left, cue };
}

/** Only `restLeft` is read and written by the timer. */
function restState(restLeft: number): ViewState {
  return { restLeft } as ViewState;
}

function advanceSeconds(seconds: number): void {
  vi.advanceTimersByTime(seconds * 1000);
}

function expectGoOnShown(
  root: HTMLElement,
  cue: { textContent: string },
): void {
  expect(cue.textContent).toBe(REST_GO_ON.text);
  expect(countSpoken(REST_GO_ON.text)).toBe(1);
  expect(root.hasAttribute("data-rest-go-on")).toBe(true);
}

describe("rest pulse", () => {
  beforeEach(() => {
    vi.stubGlobal("window", globalThis);
    vi.useFakeTimers();
    speakExactLine.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("stays quiet on the first second of rest even when the pulse is already very light", () => {
    const { root, cue } = restRoot();
    const handle = startRestTimer(
      root,
      restState(REST_60),
      true,
      vi.fn(),
      { readZone: () => "very_light" },
    );

    advanceSeconds(1);
    expect(cue.textContent).toBe("");
    expect(countSpoken(REST_GO_ON.text)).toBe(0);
    expect(root.hasAttribute("data-rest-go-on")).toBe(false);

    handle.clear();
  });

  it("asks at 3/4 of a 60s rest when the pulse is already very light", () => {
    const { root, cue } = restRoot();
    const handle = startRestTimer(
      root,
      restState(REST_60),
      true,
      vi.fn(),
      { readZone: () => "very_light" },
    );

    advanceSeconds(TO_THREE_QUARTERS_60 - 1);
    expect(countSpoken(REST_GO_ON.text)).toBe(0);
    expect(cue.textContent).toBe("");

    advanceSeconds(1);
    expectGoOnShown(root, cue);

    handle.clear();
  });

  it("asks once when the pulse drops to very light after 3/4, and does not ask again", () => {
    const { root, cue } = restRoot();
    let zone: HeartRateZone | null = "moderate";
    const handle = startRestTimer(root, restState(REST_60), true, vi.fn(), {
      readZone: () => zone,
    });

    advanceSeconds(TO_THREE_QUARTERS_60);
    expect(countSpoken(REST_GO_ON.text)).toBe(0);

    zone = "very_light";
    advanceSeconds(1);
    expectGoOnShown(root, cue);

    zone = "moderate";
    advanceSeconds(1);
    zone = "very_light";
    advanceSeconds(2);
    expect(countSpoken(REST_GO_ON.text)).toBe(1);
    expect(cue.textContent).toBe(REST_GO_ON.text);

    handle.clear();
  });

  it("offers go-on when the pulse is light after 3/4 of rest", () => {
    const { root, cue } = restRoot();
    const handle = startRestTimer(root, restState(REST_60), true, vi.fn(), {
      readZone: () => "light",
    });

    advanceSeconds(TO_THREE_QUARTERS_60);
    expectGoOnShown(root, cue);

    handle.clear();
  });

  it("shows the go-on cue without speaking when voice is off", () => {
    const { root, cue } = restRoot();
    const handle = startRestTimer(root, restState(REST_60), false, vi.fn(), {
      readZone: () => "very_light",
    });

    advanceSeconds(TO_THREE_QUARTERS_60);
    expect(cue.textContent).toBe(REST_GO_ON.text);
    expect(speakExactLine).not.toHaveBeenCalled();
    expect(root.hasAttribute("data-rest-go-on")).toBe(true);

    handle.clear();
  });

  it("keeps the go-on flag after go-on when Get ready is voice-only", () => {
    const { root, cue } = restRoot();
    const handle = startRestTimer(
      root,
      restState(REST_60),
      true,
      vi.fn(),
      { readZone: () => "very_light" },
    );

    advanceSeconds(TO_THREE_QUARTERS_60);
    expect(cue.textContent).toBe(REST_GO_ON.text);
    expect(root.hasAttribute("data-rest-go-on")).toBe(true);

    advanceSeconds(THREE_QUARTERS_LEFT_60 - GET_READY_AT_SECONDS_LEFT);
    // Schedule lines (Get ready) no longer paint; go-on held text + flag remain.
    expect(cue.textContent).toBe(REST_GO_ON.text);
    expect(root.hasAttribute("data-rest-go-on")).toBe(true);

    handle.clear();
  });

  it("speaks get ready / 5→1 / go with an empty cue when pulse offers no go-on", () => {
    const { root, cue } = restRoot();
    const onDone = vi.fn();
    // Start at 11 so the first tick lands on get_ready (10); no rested zone → no go-on paint.
    const handle = startRestTimer(
      root,
      restState(GET_READY_AT_SECONDS_LEFT + 1),
      true,
      onDone,
      { readZone: () => null },
    );

    expect(cue.textContent).toBe("");

    advanceSeconds(1);
    expect(cue.textContent).toBe("");
    expect(countSpokenById("get_ready")).toBe(1);

    advanceSeconds(5);
    expect(cue.textContent).toBe("");
    expect(countSpokenById("five")).toBe(1);

    for (const id of ["four", "three", "two", "one"] as const) {
      advanceSeconds(1);
      expect(cue.textContent).toBe("");
      expect(countSpokenById(id)).toBe(1);
    }

    advanceSeconds(1);
    expect(countSpokenById("go")).toBe(1);
    expect(onDone).toHaveBeenCalledTimes(1);

    handle.clear();
  });

  it("still paints go-on and +30 held cues on the rest cue line", () => {
    const goOn = restRoot();
    const goOnHandle = startRestTimer(
      goOn.root,
      restState(REST_60),
      true,
      vi.fn(),
      { readZone: () => "very_light" },
    );
    advanceSeconds(TO_THREE_QUARTERS_60);
    expect(goOn.cue.textContent).toBe(REST_GO_ON.text);
    goOnHandle.clear();

    const extend = restRoot();
    const extendHandle = startRestTimer(
      extend.root,
      restState(1),
      true,
      vi.fn(),
      { readZone: () => "moderate" },
    );
    advanceSeconds(1);
    expect(extend.cue.textContent).toBe(REST_EXTEND.text);
    extendHandle.clear();
  });

  it("clears the go-on flag on finish", () => {
    const { root } = restRoot();
    const handle = startRestTimer(root, restState(REST_60), true, vi.fn(), {
      readZone: () => "very_light",
    });

    advanceSeconds(TO_THREE_QUARTERS_60);
    expect(root.hasAttribute("data-rest-go-on")).toBe(true);
    handle.finish();
    expect(root.hasAttribute("data-rest-go-on")).toBe(false);

    handle.clear();
  });

  it("clears the go-on flag on clear", () => {
    const { root } = restRoot();
    const handle = startRestTimer(root, restState(REST_60), true, vi.fn(), {
      readZone: () => "very_light",
    });

    advanceSeconds(TO_THREE_QUARTERS_60);
    expect(root.hasAttribute("data-rest-go-on")).toBe(true);
    handle.clear();
    expect(root.hasAttribute("data-rest-go-on")).toBe(false);
  });

  it("stays quiet when the pulse only settles inside Get ready", () => {
    const { root, cue } = restRoot();
    const onDone = vi.fn();
    const handle = startRestTimer(
      root,
      restState(GET_READY_AT_SECONDS_LEFT + 1),
      true,
      onDone,
      { readZone: () => "very_light" },
    );

    advanceSeconds(GET_READY_AT_SECONDS_LEFT + 1);
    expect(countSpoken(REST_GO_ON.text)).toBe(0);
    expect(cue.textContent).not.toBe(REST_GO_ON.text);
    expect(onDone).toHaveBeenCalledTimes(1);

    handle.clear();
  });

  it("stays quiet for a short rest where 3/4 lands inside Get ready", () => {
    const { root, cue } = restRoot();
    const onDone = vi.fn();
    const handle = startRestTimer(
      root,
      restState(20),
      true,
      onDone,
      { readZone: () => "very_light" },
    );

    advanceSeconds(20);
    expect(countSpoken(REST_GO_ON.text)).toBe(0);
    expect(cue.textContent).not.toBe(REST_GO_ON.text);
    expect(onDone).toHaveBeenCalledTimes(1);

    handle.clear();
  });

  it("starts a new 3/4 window on a +30 extension when go-on was never asked", () => {
    const { root, cue } = restRoot();
    let zone: HeartRateZone | null = "moderate";
    const handle = startRestTimer(root, restState(REST_60), true, vi.fn(), {
      readZone: () => zone,
    });

    advanceSeconds(REST_60);
    expect(cue.textContent).toBe(REST_EXTEND.text);
    expect(countSpoken(REST_GO_ON.text)).toBe(0);

    zone = "very_light";
    advanceSeconds(1);
    expect(countSpoken(REST_GO_ON.text)).toBe(0);
    expect(cue.textContent).toBe(REST_EXTEND.text);

    // 15s left on the added 30s would be 3/4 of a 60s rest, but not of this 30s window.
    advanceSeconds(THREE_QUARTERS_LEFT_60 - 1);
    expect(countSpoken(REST_GO_ON.text)).toBe(0);

    handle.clear();
  });

  it("does not re-offer go-on after +30 if it was already asked", () => {
    const { root, cue } = restRoot();
    let zone: HeartRateZone | null = "very_light";
    const handle = startRestTimer(root, restState(REST_60), true, vi.fn(), {
      readZone: () => zone,
    });

    advanceSeconds(TO_THREE_QUARTERS_60);
    expect(countSpoken(REST_GO_ON.text)).toBe(1);

    zone = "hard";
    advanceSeconds(THREE_QUARTERS_LEFT_60);
    expect(cue.textContent).toBe(REST_EXTEND.text);
    expect(countSpoken(REST_EXTEND.text)).toBe(1);

    zone = "very_light";
    advanceSeconds(REST_ADD_SECONDS);
    expect(countSpoken(REST_GO_ON.text)).toBe(1);

    handle.clear();
  });

  it("adds rest again on a second hot expiry, then ends once the pulse settles", () => {
    const { root, left, cue } = restRoot();
    let zone: HeartRateZone | null = "moderate";
    const onDone = vi.fn();
    const handle = startRestTimer(root, restState(1), true, onDone, {
      readZone: () => zone,
    });

    advanceSeconds(1);
    expect(onDone).not.toHaveBeenCalled();
    expect(left.textContent).toBe(String(REST_ADD_SECONDS));
    expect(cue.textContent).toBe(REST_EXTEND.text);
    expect(countSpoken(REST_EXTEND.text)).toBe(1);

    advanceSeconds(REST_ADD_SECONDS);
    expect(onDone).not.toHaveBeenCalled();
    expect(left.textContent).toBe(String(REST_ADD_SECONDS));
    expect(countSpoken(REST_EXTEND.text)).toBe(2);

    zone = "light";
    advanceSeconds(REST_ADD_SECONDS);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(countSpoken(REST_EXTEND.text)).toBe(2);

    handle.clear();
  });

  it("extends without speaking when voice is off", () => {
    const { root, left, cue } = restRoot();
    const onDone = vi.fn();
    const handle = startRestTimer(root, restState(1), false, onDone, {
      readZone: () => "moderate",
    });

    advanceSeconds(1);
    expect(onDone).not.toHaveBeenCalled();
    expect(left.textContent).toBe(String(REST_ADD_SECONDS));
    expect(cue.textContent).toBe(REST_EXTEND.text);
    expect(speakExactLine).not.toHaveBeenCalled();

    handle.clear();
  });

  it("ends on the clock when there is no pulse", () => {
    const { root } = restRoot();
    const onDone = vi.fn();
    const state = restState(1);
    const handle = startRestTimer(root, state, true, onDone, {
      readZone: () => null,
    });

    advanceSeconds(1);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(state.restLeft).toBe(0);
    expect(countSpoken(REST_EXTEND.text)).toBe(0);
    expect(countSpoken(REST_GO_ON.text)).toBe(0);

    handle.clear();
  });

  describe("go cue at zero", () => {
    function startRest(options: {
      restLeft: number;
      withVoice: boolean;
      timedNext?: boolean;
      readZone?: () => HeartRateZone | null;
    }) {
      const { root } = restRoot();
      const onDone = vi.fn();
      const handle = startRestTimer(
        root,
        restState(options.restLeft),
        options.withVoice,
        onDone,
        {
          timedNext: options.timedNext,
          readZone: options.readZone ?? (() => null),
        },
      );
      return { handle, onDone };
    }

    it("speaks go when rest reaches zero", () => {
      const { handle, onDone } = startRest({
        restLeft: 1,
        withVoice: true,
      });

      advanceSeconds(1);
      expect(onDone).toHaveBeenCalledTimes(1);
      expect(countSpokenById("go")).toBe(1);

      handle.clear();
    });

    it("speaks go when a short timed-next rest reaches zero", () => {
      const { handle, onDone } = startRest({
        restLeft: 2,
        withVoice: true,
        timedNext: true,
      });

      advanceSeconds(2);
      expect(onDone).toHaveBeenCalledTimes(1);
      expect(countSpokenById("go")).toBe(1);

      handle.clear();
    });

    it("stays silent at zero when voice is off", () => {
      const { handle, onDone } = startRest({
        restLeft: 2,
        withVoice: false,
        timedNext: true,
      });

      advanceSeconds(2);
      expect(onDone).toHaveBeenCalledTimes(1);
      expect(speakExactLine).not.toHaveBeenCalled();

      handle.clear();
    });

    it("does not speak go when the athlete finishes rest early", () => {
      const { handle, onDone } = startRest({
        restLeft: 10,
        withVoice: true,
        timedNext: true,
      });

      advanceSeconds(1);
      handle.finish();
      expect(onDone).toHaveBeenCalledTimes(1);
      expect(countSpokenById("go")).toBe(0);

      handle.clear();
    });

    it("does not speak go when a hot expiry extends the rest", () => {
      const { handle, onDone } = startRest({
        restLeft: 1,
        withVoice: true,
        readZone: () => "moderate",
      });

      advanceSeconds(1);
      expect(onDone).not.toHaveBeenCalled();
      expect(countSpokenById("go")).toBe(0);
      expect(countSpoken(REST_EXTEND.text)).toBe(1);

      handle.clear();
    });
  });

  it("ends immediately on finish while an extension is running", () => {
    const { root } = restRoot();
    const onDone = vi.fn();
    const state = restState(1);
    const handle = startRestTimer(root, state, true, onDone, {
      readZone: () => "hard",
    });

    advanceSeconds(1);
    expect(state.restLeft).toBe(REST_ADD_SECONDS);
    handle.finish();
    expect(state.restLeft).toBe(0);
    advanceSeconds(REST_ADD_SECONDS);
    expect(onDone).toHaveBeenCalledTimes(1);

    handle.clear();
  });

  it("calls onDone only once when finish is repeated", () => {
    const { root } = restRoot();
    const onDone = vi.fn();
    const handle = startRestTimer(root, restState(20), true, onDone, {
      readZone: () => null,
    });

    handle.finish();
    handle.finish();
    expect(onDone).toHaveBeenCalledTimes(1);

    handle.clear();
  });

  it("stops the interval when clear is called", () => {
    const { root } = restRoot();
    const onDone = vi.fn();
    const handle = startRestTimer(root, restState(30), true, onDone, {
      readZone: () => null,
    });

    handle.clear();
    advanceSeconds(60);
    expect(onDone).not.toHaveBeenCalled();
  });
});
