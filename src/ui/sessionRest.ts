import type { HeartRateZone } from "../pulse/hrZones";
import { speakExactLine } from "../voice/coachVoice";
import { pickLine, type CoachLine } from "../voice/lines";
import { cueSchedule, REST_COUNTDOWN_FROM, type RestCueEvent } from "../voice/restCue";
import { REST_ADD_SECONDS, shouldAddRest, shouldOfferRestedGoOn } from "./restPulse";
import type { ViewState } from "./sessionTypes";

function cueAt(
  left: number,
  schedule: readonly RestCueEvent[],
): RestCueEvent | undefined {
  return schedule.find((event) => event.atSecondsLeft === left);
}

function speakRestCue(
  secondsLeft: number,
  schedule: readonly RestCueEvent[],
  spoken: Set<number>,
): void {
  const due = cueAt(secondsLeft, schedule);
  if (!due || spoken.has(secondsLeft)) {
    return;
  }
  spoken.add(secondsLeft);
  void speakExactLine({
    id: due.lineId,
    assetKey: due.assetKey,
    text: due.text,
  });
}

/** Paint rest seconds and interactive held cue (go-on / +30); schedule lines stay voice-only. */
function paintRest(root: HTMLElement, left: number, heldCue: CoachLine | null): void {
  setText(root, "[data-rest-left]", String(Math.max(left, 0)));
  setText(root, "[data-rest-cue]", heldCue?.text ?? "");
  // While "want to go on?" stands, the accent moves from the seconds to Start (CSS).
  setGoOnFlag(root, heldCue?.id === "rest_go_on");
  lockStepper(root, left <= REST_COUNTDOWN_FROM);
}

const GO_ON_ATTR = "data-rest-go-on";

function setGoOnFlag(root: HTMLElement, on: boolean): void {
  if (root.hasAttribute(GO_ON_ATTR) !== on) {
    root.toggleAttribute(GO_ON_ATTR, on);
  }
}

/** In the spoken countdown the next set's dose is settled: a late tap must not change it. */
function lockStepper(root: HTMLElement, locked: boolean): void {
  root.querySelectorAll<HTMLButtonElement>("[data-reps-minus], [data-reps-plus]").forEach((button) => {
    if (button.disabled !== locked) {
      button.disabled = locked;
    }
  });
}

export interface RestTimerHandle {
  clear: () => void;
  /** End the rest now: stop the countdown and hand over as if it ran out. */
  finish: () => void;
}

export interface RestTimerOptions {
  /** Next work is a hold / timed station — no 5–1 countdown. */
  timedNext?: boolean;
  /** Live band, or null when the strap has no usable reading. */
  readZone?: () => HeartRateZone | null;
}

interface RestTickState {
  /** Length of this rest stretch: initial rest, or 30 after a +30. */
  restDuration: number;
  /** Go-on was offered: block a second ask, extensions included. */
  alreadyAsked: boolean;
  heldCue: CoachLine | null;
  schedule: RestCueEvent[];
  spokenForRest: Set<number>;
}

type RestTickOutcome = "continue" | "extended" | "finished";

export function startRestTimer(
  root: HTMLElement,
  state: ViewState,
  withVoice: boolean,
  onDoneRest: () => void,
  options: RestTimerOptions = {},
): RestTimerHandle {
  const readZone = options.readZone ?? (() => null);
  const timedNext = options.timedNext === true;
  const tickState: RestTickState = {
    restDuration: state.restLeft,
    alreadyAsked: false,
    heldCue: null,
    schedule: restSchedule(state.restLeft, withVoice, timedNext),
    spokenForRest: new Set<number>(),
  };
  let finished = false;

  const paint = (): void => {
    paintRest(root, state.restLeft, tickState.heldCue);
  };

  const clearGoOn = (): void => {
    setGoOnFlag(root, false);
  };

  const speakLine = (line: CoachLine): void => {
    if (!withVoice) {
      return;
    }
    void speakExactLine(line);
  };

  const speakDueCue = (secondsLeft: number): void => {
    if (!withVoice) {
      return;
    }
    speakRestCue(secondsLeft, tickState.schedule, tickState.spokenForRest);
  };

  const finish = (): void => {
    if (finished) {
      return;
    }
    finished = true;
    window.clearInterval(timerId);
    state.restLeft = 0;
    clearGoOn();
    onDoneRest();
  };

  const speakZeroCueThenFinish = (): void => {
    paint();
    speakDueCue(0);
    finish();
  };

  const extendRest = (): void => {
    // One go-on ask for the whole rest, including later extensions.
    state.restLeft = REST_ADD_SECONDS;
    tickState.restDuration = REST_ADD_SECONDS;
    tickState.schedule = restSchedule(state.restLeft, withVoice, timedNext);
    tickState.spokenForRest.clear();
    const extendLine = pickLine("rest_extend");
    tickState.heldCue = extendLine;
    paint();
    speakLine(extendLine);
  };

  const offerRestedGoOnIfDue = (zone: HeartRateZone | null): void => {
    const due = shouldOfferRestedGoOn({
      zone,
      secondsLeft: state.restLeft,
      restDuration: tickState.restDuration,
      alreadyAsked: tickState.alreadyAsked,
    });
    if (!due) {
      return;
    }
    tickState.alreadyAsked = true;
    const goOnLine = pickLine("rest_go_on");
    tickState.heldCue = goOnLine;
    speakLine(goOnLine);
  };

  const onTick = (): RestTickOutcome => {
    state.restLeft -= 1;
    const zone = readZone();
    if (state.restLeft <= 0) {
      if (shouldAddRest(zone)) {
        extendRest();
        return "extended";
      }
      speakZeroCueThenFinish();
      return "finished";
    }
    offerRestedGoOnIfDue(zone);
    paint();
    speakDueCue(state.restLeft);
    return "continue";
  };

  paint();

  const timerId = window.setInterval(() => {
    onTick();
  }, 1000);

  return {
    clear: () => {
      window.clearInterval(timerId);
      clearGoOn();
    },
    finish,
  };
}

function restSchedule(
  remainingSeconds: number,
  withVoice: boolean,
  timedNext: boolean,
): RestCueEvent[] {
  if (!withVoice) {
    return [];
  }
  return cueSchedule(remainingSeconds, { timedNext });
}

/** Write only on change: the cue is a live region, and rewriting the same text can make a screen reader repeat it. */
function setText(root: HTMLElement, selector: string, text: string): void {
  const el = root.querySelector(selector);
  if (el && el.textContent !== text) {
    el.textContent = text;
  }
}
