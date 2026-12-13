import { holdCueSchedule } from "../voice/holdCue";
import { paintHoldCountdown, speakDueHoldCue } from "./holdCuePlayback";
import type { ViewState } from "./sessionTypes";

export interface WorkHoldTimerHandle {
  /** Stop the clock without pasting (leave phase / skip). */
  clear: () => void;
  /** Freeze the clock; returns elapsed seconds held (≥ 1). */
  stop: () => number;
  /** Freeze countdown and cues until restart. */
  pause: () => void;
  /** Reset to the full prescribed hold and run again. */
  restart: () => void;
  /** Hero value: remaining while counting down, total elapsed after 0 / when stopped. */
  displaySeconds: () => number;
  /** Seconds held since start (or since last restart). */
  elapsedSeconds: () => number;
  isStopped: () => boolean;
  isPaused: () => boolean;
}

/**
 * Work-hold countdown: halfway / 5–1 / hold_done at 0, then count up.
 * Does not auto-complete the set — athlete Stop / Log / Failed.
 * Pause freezes; Restart resets to the full hold (#383).
 */
export function startWorkHold(
  root: HTMLElement,
  state: ViewState,
  holdSeconds: number,
): WorkHoldTimerHandle {
  if (!Number.isInteger(holdSeconds) || holdSeconds < 1) {
    throw new Error(`holdSeconds must be a positive integer; got ${holdSeconds}`);
  }

  const schedule = holdCueSchedule(holdSeconds, {
    random: Math.random,
    effort: "hold",
    includeCountdown: true,
    includeHoldDone: true,
  });
  const spoken = new Set<number>();
  let elapsed = 0;
  let stopped = false;
  let paused = false;
  let finished = false;

  const displaySeconds = (): number =>
    elapsed >= holdSeconds ? Math.max(elapsed, holdSeconds) : holdSeconds - elapsed;

  const sync = (): void => {
    const display = displaySeconds();
    const remaining = Math.max(0, holdSeconds - elapsed);
    state.holdLeft = remaining;
    state.holdLiveSeconds = display;
    state.holdPaused = paused;
    paintHoldCountdown(root, "[data-work-hold-left]", display);
  };

  sync();

  const stopClock = (): void => {
    if (finished) {
      return;
    }
    finished = true;
    window.clearInterval(timerId);
  };

  const timerId = window.setInterval(() => {
    if (stopped || paused) {
      return;
    }
    elapsed += 1;
    const remaining = Math.max(0, holdSeconds - elapsed);
    sync();
    if (elapsed <= holdSeconds) {
      speakDueHoldCue(remaining, schedule, spoken);
    }
  }, 1000);

  return {
    clear: () => {
      stopClock();
      paused = false;
      state.holdPaused = false;
      state.holdLeft = 0;
    },
    stop: () => {
      if (stopped) {
        return Math.max(1, elapsed);
      }
      stopped = true;
      paused = false;
      state.holdPaused = false;
      stopClock();
      const held = Math.max(1, elapsed);
      elapsed = held;
      state.holdLeft = 0;
      state.holdLiveSeconds = held;
      paintHoldCountdown(root, "[data-work-hold-left]", held);
      return held;
    },
    pause: () => {
      if (stopped || finished || paused) {
        return;
      }
      paused = true;
      state.holdPaused = true;
    },
    restart: () => {
      if (stopped || finished) {
        return;
      }
      elapsed = 0;
      paused = false;
      spoken.clear();
      sync();
    },
    displaySeconds,
    elapsedSeconds: () => elapsed,
    isStopped: () => stopped,
    isPaused: () => paused,
  };
}
