import {
  SIDE_SWITCH_SECONDS,
  sideSwitchAt,
  stationEffort,
  type WarmupStep,
} from "../rules/warmupPlan";
import { setKettlebellCoachContext } from "../voice/coachContext";
import { holdCueSchedule } from "../voice/holdCue";
import { isKettlebellExercise } from "../voice/kettlebellExercise";
import { paintHoldCountdown, speakDueHoldCue } from "./holdCuePlayback";
import type { ViewState } from "./sessionTypes";

export { sideSwitchAt };

export interface WarmupTimerHandle {
  clear: () => void;
  /** End the station now (the forward swipe): as if its clock ran out. */
  finish: () => void;
  /** Freeze hold and side-switch ticks until resume. */
  pause: () => void;
  /** Continue from the same remaining time. */
  resume: () => void;
  isPaused: () => boolean;
}

export interface WarmupRunnerCallbacks {
  onRestGap: (gapSeconds: number, resumeStations: () => void, speak: boolean) => void;
  onAdvance: () => void;
  onPaint: () => void;
  /** Halfway through a per-side station: cue "change side" (voice). */
  onSideSwitch?: () => void;
}

/** Seed hold countdown on state before the first paint of a station. */
export function seedStationHold(state: ViewState, step: WarmupStep | undefined): void {
  state.holdLeft = step?.holdSeconds ?? 0;
  state.sideSwitchLeft = 0;
  state.stationPaused = false;
}

function showSideSwitch(root: HTMLElement, secondsLeft: number | null): void {
  const banner = root.querySelector<HTMLElement>("[data-side-switch]");
  if (!banner) {
    return;
  }
  banner.hidden = secondsLeft === null;
  const count = banner.querySelector("[data-side-switch-left]");
  if (count && secondsLeft !== null) {
    count.textContent = String(secondsLeft);
  }
}

/**
 * Run one timed station (warm-up or cool-down): count the hold down, then
 * take the gap as a short rest and come back to `stationPhase` to advance.
 * A per-side station stops the clock halfway for a short "Change side" pause;
 * any other long enough hold gets one spoken halfway cue instead.
 * Athlete Pause freezes ticks (including side-switch) until Unpause.
 */
export function startStationHold(
  root: HTMLElement,
  step: WarmupStep | undefined,
  state: ViewState,
  stationPhase: "warmup" | "cooldown",
  callbacks: WarmupRunnerCallbacks,
): WarmupTimerHandle | null {
  if (!step) {
    callbacks.onAdvance();
    return null;
  }
  let left = step.holdSeconds;
  const switchAt = sideSwitchAt(step);
  let switchLeft = 0;
  let paused = false;
  const kettlebellContext = isKettlebellExercise(step);
  setKettlebellCoachContext(kettlebellContext);
  const schedule = stationHoldCues(step, kettlebellContext);
  const spoken = new Set<number>();
  state.stationPaused = false;
  syncHoldProgress(state, left, switchLeft);
  paintHoldCountdown(root, "[data-warmup-left]", left);

  const finishHold = (): void => {
    state.stationPaused = false;
    syncHoldProgress(state, 0, 0);
    const gap = step.gapSecondsAfter;
    if (gap > 0) {
      state.phase = "rest";
      state.restLeft = gap;
      callbacks.onPaint();
      callbacks.onRestGap(
        gap,
        () => {
          state.phase = stationPhase;
          callbacks.onAdvance();
        },
        SPEAK_ON_STATION_GAP,
      );
    } else {
      callbacks.onAdvance();
    }
  };

  const tickSwitch = (): void => {
    switchLeft -= 1;
    syncHoldProgress(state, left, switchLeft);
    showSideSwitch(root, switchLeft > 0 ? switchLeft : null);
  };

  const tickHold = (): boolean => {
    left -= 1;
    paintHoldCountdown(root, "[data-warmup-left]", left);
    speakDueHoldCue(left, schedule, spoken);
    if (left === switchAt && left > 0) {
      switchLeft = SIDE_SWITCH_SECONDS;
      showSideSwitch(root, switchLeft);
      callbacks.onSideSwitch?.();
    }
    syncHoldProgress(state, left, switchLeft);
    return left <= 0;
  };

  /** The redraw starts from the full station, so put the running clock back on it. */
  const setPaused = (next: boolean): void => {
    paused = next;
    state.stationPaused = next;
    callbacks.onPaint();
    paintHoldCountdown(root, "[data-warmup-left]", left);
    showSideSwitch(root, switchLeft > 0 ? switchLeft : null);
  };

  let finished = false;
  const finish = (): void => {
    if (finished) {
      return;
    }
    finished = true;
    window.clearInterval(timerId);
    finishHold();
  };

  const timerId = window.setInterval(() => {
    if (paused) {
      return;
    }
    if (switchLeft > 0) {
      tickSwitch();
      return;
    }
    if (tickHold()) {
      finish();
    }
  }, 1000);

  return {
    clear: () => {
      window.clearInterval(timerId);
      state.stationPaused = false;
      syncHoldProgress(state, 0, 0);
    },
    finish,
    pause: () => {
      if (!finished && !paused) {
        setPaused(true);
      }
    },
    resume: () => {
      if (!finished && paused) {
        setPaused(false);
      }
    },
    isPaused: () => paused,
  };
}

/** Warm-up and cool-down gaps both speak the rest cluster (get ready, 5→1, go). */
const SPEAK_ON_STATION_GAP = true;

/**
 * One-sided warm-up and cool-down holds: halfway when it fits, then 5→1
 * and hold_done. A per-side station speaks "Change side" instead.
 */
function stationHoldCues(step: WarmupStep, kettlebellContext: boolean) {
  if (sideSwitchAt(step) !== null) {
    return [];
  }
  return holdCueSchedule(step.holdSeconds, {
    random: Math.random,
    effort: stationEffort(step),
    kettlebellContext,
    includeCountdown: true,
    includeHoldDone: true,
  });
}

function syncHoldProgress(state: ViewState, holdLeft: number, sideSwitchLeft: number): void {
  state.holdLeft = holdLeft;
  state.sideSwitchLeft = sideSwitchLeft;
}
