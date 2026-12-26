import { EXERCISE_GRAPH } from "../data/exerciseGraph";
import { doodleMarkup } from "../doodles/doodleMarkup";
import { resolveExerciseTiming } from "../domain/timing";
import type { EffortKind } from "../domain/types";
import { displayExerciseName } from "../library/displayName";
import { personalBestWorkHtml, type PersonalBestUnit } from "../library/personalBest";
import { escapeHtml } from "../library/present";
import {
  isNativePulseAvailable,
  PULSE_STRAP_ALREADY_CONNECTED,
  PULSE_STRAP_CONNECTED,
} from "../pulse/hrMonitor";
import type { PlannedSession, PlannedWorkItem } from "../rules/planSession";
import { loadMemories } from "../session/history";
import { formatClock, sessionClockSnapshot } from "../session/sessionClock";
import { prescribedForNextSet } from "../session/setLog";
import { cooldownOfferLabel } from "../rules/sessionDuration";
import { theoreticalRemainingSeconds } from "./sessionClockProgress";
import {
  SIDE_SWITCH_SECONDS,
  stationEffort,
  warmupStepExerciseId,
  warmupViewSeconds,
  type WarmupStep,
} from "../rules/warmupPlan";
import {
  chalkNowLabel,
  chalkRailNotches,
  isCooldownSurface,
  isWarmupSurface,
} from "./sessionChalkStrip";
import {
  cooldownSteps,
  currentWork,
  isCooldownLeadInRest,
  isGetReadyRest,
} from "./sessionState";
import { formatSetLabel, warmupStationSetLabel } from "./sessionStationSet";
import type { ViewState } from "./sessionTypes";
import { doseNoteHtml } from "./sessionDoseNote";
import { weightControlsHtml } from "./sessionWeightControls";
import { isPulseLost, pulseChipHtml } from "./sessionPulse";
import "../styles/session.css";

/** Mid-session Swap / Easier / Skip today / Never again controls on the work stage. */
export interface WorkAdjustUi {
  easierAvailable: boolean;
  swapOpen: boolean;
  swapOptions: readonly { id: string; name: string }[];
  status?: string;
  showUndo?: boolean;
}

export function shellHtml(
  planned: PlannedSession,
  state: ViewState,
  adjust: WorkAdjustUi | null = null,
): string {
  const light = planned.lightDay || planned.deload ? "light-day" : "";
  const surface = surfaceHtml(planned, state, adjust);
  const pendingUndo = pendingAdjustNoticeHtml(adjust, surface.workToolbar);
  return `
    <main class="shell session ${light}${state.phase === "rest" ? " session--rest" : ""}">
      <header class="session-top">
        ${sessionClockHtml(planned, state)}
        ${chalkHtml(planned, state)}
      </header>
      ${pendingUndo}
      ${surface.body}
      ${pulseBarHtml(
        state,
        surface.barActions,
        isWarmupSurface(planned, state) || state.pulse.connected,
      )}
    </main>
  `;
}

/** Visually-hidden “No easier step” copy when Easier is disabled. */
const EASIER_REASON_ID = "work-no-easier";

type HoldBarOptions = {
  holdStop: boolean;
  holdStopped: boolean;
  holdPaused: boolean;
};

const NO_HOLD_BAR: HoldBarOptions = {
  holdStop: false,
  holdStopped: false,
  holdPaused: false,
};

/**
 * Sticky work bar: hold Pause/Restart · Stop on line 1 (when timed), Log set on
 * line 2. Outcome/adjust controls live in the exercise body row (#408).
 */
function workActionsHtml(options: HoldBarOptions = NO_HOLD_BAR): string {
  return `
        <div class="work-actions">
          ${holdStickyRowHtml(options)}
          <button type="button" class="cta" data-log-set>Log set</button>
        </div>`;
}

/** Pause/Restart · Stop row; empty when the set is not a timed hold. */
function holdStickyRowHtml(options: HoldBarOptions): string {
  const pause = holdPauseRestartButtonHtml(options);
  const stop = holdStopButtonHtml(options);
  if (!pause && !stop) {
    return "";
  }
  return `<div class="work-actions-hold">${pause}${stop}</div>`;
}

/** Pause ↔ Restart beside Stop on a live work hold (#383). */
function holdPauseRestartButtonHtml(options: HoldBarOptions): string {
  if (!options.holdStop || options.holdStopped) {
    return "";
  }
  const label = options.holdPaused ? "Restart" : "Pause";
  return `<button type="button" class="cta" data-hold-pause>${label}</button>`;
}

function holdStopButtonHtml(options: HoldBarOptions): string {
  if (!options.holdStop) {
    return "";
  }
  const disabled = options.holdStopped ? " disabled" : "";
  return `<button type="button" class="cta" data-hold-stop${disabled}>Stop</button>`;
}

/** Success copy the pulse chip already conveys — keep the status line quiet. */
const QUIET_PULSE_SUCCESS = new Set([
  PULSE_STRAP_CONNECTED,
  PULSE_STRAP_ALREADY_CONNECTED,
]);

/** True only for problem / progress copy — not success when the chip already shows linked. */
function shouldShowPulseStatus(status: string | null): status is string {
  if (!status) {
    return false;
  }
  return !QUIET_PULSE_SUCCESS.has(status);
}

function pulseStatusHtml(status: string | null): string {
  if (!shouldShowPulseStatus(status)) {
    return "";
  }
  return `<p class="session-bar-status" data-pulse-status>${escapeHtml(status)}</p>`;
}

/** Pinned to the bottom, in thumb reach: the set actions (during work), the pulse reading and the Strap controls. */
function pulseBarHtml(state: ViewState, actions: string, showPulse: boolean): string {
  const pulseClass = isPulseLost(state) ? " pulse-lost" : "";
  return `
      <footer class="session-bar pulse-row${pulseClass}">
        ${actions}
        ${pulseStatusHtml(state.pulseStatus)}
        ${showPulse ? pulseChipHtml(state) : ""}
        <details class="pulse-more strap">
          <summary>Strap</summary>
          <div class="strap-actions">${pulseControlsHtml(state)}</div>
        </details>
      </footer>`;
}

/** "Elapsed 0:01 · Left 31:40", each number in its own hook for the 1 s repaint. */
function sessionClockHtml(
  planned: PlannedSession,
  state: ViewState,
  nowMs: number = Date.now(),
): string {
  const clock = sessionClockSnapshot(
    state.startedAtMs,
    nowMs,
    theoreticalRemainingSeconds(planned, state),
  );
  return `<div class="session-clock" data-session-clock>
          <p class="session-clock-part"><span class="session-clock-label">Elapsed</span> <span class="session-clock-num" data-session-elapsed>${formatClock(clock.elapsedSeconds)}</span></p>
          <span class="visually-hidden">·</span>
          <p class="session-clock-part"><span class="session-clock-label">Left</span> <span class="session-clock-num" data-session-left>${formatClock(clock.remainingSeconds)}</span></p>
        </div>`;
}

function pulseControlsHtml(state: ViewState): string {
  if (isNativePulseAvailable()) {
    const connectDisabled = state.pulse.connected ? " disabled" : "";
    return `
      <button type="button" data-pulse-connect${connectDisabled}>Connect pulse</button>
      <button type="button" data-pulse-disconnect>Disconnect</button>
    `;
  }
  return `
    <button type="button" data-sim-pulse-ok>Pulse ok</button>
    <button type="button" data-sim-pulse-lost>Pulse lost</button>
  `;
}

/** Segmented station bar (warm-up, each work slot, cool-down), then the small "now" line. */
function chalkHtml(planned: PlannedSession, state: ViewState): string {
  const now = escapeHtml(chalkNowLabel(planned, state));
  const notches = chalkRailNotches(planned, state)
    .map((notch) => {
      const classAttr = notch.className ? ` class="${notch.className}"` : "";
      const current = notch.className === "active" ? ` aria-current="step"` : "";
      return `<li${classAttr}${current}><span class="visually-hidden">${escapeHtml(notch.title)}</span></li>`;
    })
    .join("");
  return `
        <ol class="session-rail" role="list" aria-label="Stations">${notches}</ol>
        <p class="chalk-now">${now}</p>
  `;
}

/** The move in one sentence, from the curated Library text. */
function summaryHtml(summary: string | undefined): string {
  return summary ? `<p class="lib-summary session-summary">${escapeHtml(summary)}</p>` : "";
}

/**
 * What to keep in mind while doing the move: the form cues, then anything
 * the athlete's joint history adds. Always visible, never behind a tap.
 */
function attentionHtml(cues: readonly string[], cautions: readonly string[] = []): string {
  if (cues.length === 0 && cautions.length === 0) {
    return "";
  }
  const cueItems = cues.map((cue) => `<li>${escapeHtml(cue)}</li>`).join("");
  const jointItems = cautions.map((note) => `<li class="attention-joint">${escapeHtml(note)}</li>`).join("");
  return `<div class="session-attention" data-attention><p class="eyebrow">Pay attention to</p><ul class="cues">${cueItems}${jointItems}</ul></div>`;
}

/** Collapsible step-by-step instructions for the current exercise. */
function stepsHtml(item: PlannedWorkItem): string {
  if (!item.steps?.length) {
    return "";
  }
  const steps = item.steps.map((step) => `<li>${escapeHtml(step)}</li>`).join("");
  return `<details class="session-howto"><summary>How to</summary><ol class="lib-steps">${steps}</ol></details>`;
}


interface Surface {
  body: string;
  /** Set actions for the bottom bar; only a working set has them. */
  barActions: string;
  /** True when the full work adjust toolbar is already inside `body`. */
  workToolbar: boolean;
}

function offWork(body: string, barActions = ""): Surface {
  return { body, barActions, workToolbar: false };
}

/** Bottom primary Pause ↔ Unpause on a running warm-up / cool-down station. */
function stationPauseBarHtml(state: ViewState): string {
  if (state.phase !== "warmup" && state.phase !== "cooldown") {
    return "";
  }
  const label = state.stationPaused ? "Unpause" : "Pause";
  return `
        <div class="work-actions">
          <button type="button" class="cta station-pause-cta" data-station-pause>${label}</button>
        </div>`;
}

function surfaceHtml(
  planned: PlannedSession,
  state: ViewState,
  adjust: WorkAdjustUi | null,
): Surface {
  const surface = stageSurfaceHtml(planned, state, adjust);
  if (state.phase !== "rest") {
    return surface;
  }
  return { ...surface, barActions: restActionsHtml(planned, state) };
}

/**
 * The rest's bottom bar: next-set stepper (rest between sets only), then Start,
 * which ends the rest like a left swipe (WCAG 2.5.1), then the swipe hint.
 * Warm-up and cool-down gaps have no work state, so they get "Start now" alone.
 */
function restActionsHtml(planned: PlannedSession, state: ViewState): string {
  const item = state.workState ? currentWork(planned, state) : null;
  const label = item ? `Start set ${state.setIndex}` : "Start now";
  const stepper = item ? restRepsStepperHtml(item, state) : "";
  return `
        <div class="work-actions rest-actions">
          ${stepper}
          <button type="button" class="cta" data-rest-skip>${escapeHtml(label)}</button>
          <p class="hint rest-hint">or swipe left</p>
        </div>`;
}

/** "− 12 reps +": the next set's dose, adjustable until the last 5 s. */
function restRepsStepperHtml(item: PlannedWorkItem, state: ViewState): string {
  const unit = workUnit(item);
  const value = `<span class="rest-reps-value"><span class="reps-edit">${nextSetReps(state, 0)}</span> <span class="rest-reps-unit">${unit}</span></span>`;
  return repsStepperHtml("rest-reps-row", value, { unit, label: "Next set reps" });
}

function stageSurfaceHtml(
  planned: PlannedSession,
  state: ViewState,
  adjust: WorkAdjustUi | null,
): Surface {
  if (isWarmupSurface(planned, state)) {
    return offWork(warmupHtml(planned, state), stationPauseBarHtml(state));
  }
  // Cool-down Get ready must beat the cool-down surface (gap HTML would skip stretch 0).
  if (isCooldownLeadInRest(state)) {
    return offWork(restHtml(planned, state));
  }
  if (isCooldownSurface(planned, state)) {
    return offWork(cooldownHtml(planned, state), stationPauseBarHtml(state));
  }
  if (state.phase === "done") {
    return offWork(doneHtml(planned, state));
  }
  if (state.phase === "rest" && state.workState) {
    return offWork(restHtml(planned, state));
  }
  const item = currentWork(planned, state);
  if (!item) {
    return offWork(`<section class="session-read"><p class="tagline">No work items.</p></section>`);
  }
  const timedHold = workUnit(item) === "s";
  return {
    body: workHtml(item, state, adjust),
    barActions: workActionsHtml({
      holdStop: timedHold,
      holdStopped: timedHold && state.holdClockStopped,
      holdPaused: timedHold && state.holdPaused,
    }),
    workToolbar: true,
  };
}

function warmupHtml(planned: PlannedSession, state: ViewState): string {
  if (!planned.warmup[state.warmupIndex]) {
    return `<section class="session-read"><p class="tagline">Warmup complete</p></section>`;
  }
  return stationOrGapHtml("Warmup", planned.warmup, state.warmupIndex, state, true);
}

function cooldownHtml(planned: PlannedSession, state: ViewState): string {
  const steps = cooldownSteps(planned);
  if (!steps[state.cooldownIndex]) {
    return `<section class="session-read"><p class="tagline">Cool-down complete</p></section>`;
  }
  return `
    ${stationOrGapHtml("Cool-down", steps, state.cooldownIndex, state, false)}
    <div class="work-actions-secondary session-end-cooldown">
      <button type="button" class="btn-quiet" data-cooldown-skip>End cool-down</button>
    </div>
  `;
}

/** Hidden banner the station timer shows during the halfway change-side pause. */
function sideSwitchHtml(step: WarmupStep): string {
  if (step.perSide !== true) {
    return "";
  }
  return `<p class="side-switch" data-side-switch hidden>Change side · <span data-side-switch-left>${SIDE_SWITCH_SECONDS}</span></p>`;
}

function warmupNotForMeHtml(exerciseId: string, move: string): string {
  return `<p class="work-actions-secondary"><button type="button" class="btn-quiet" data-warmup-not-for-me data-exercise-id="${escapeHtml(exerciseId)}" aria-label="Not for me: ${escapeHtml(move)}">Not for me</button></p>`;
}

/** What the clock on a timed station means: keep repping, or keep still. */
const STATION_EFFORT: Record<EffortKind, { label: string; note: string }> = {
  reps: { label: "reps for", note: "Keep repping at a steady pace until the time is up" },
  hold: { label: "hold", note: "Keep still in the position until the time is up" },
};

/** Authored dose lines shown under the station hold / reps-for note. */
function stationDoseRecsHtml(extraCues: readonly string[] | undefined): string {
  if (!extraCues?.length) {
    return "";
  }
  const items = extraCues.map((line) => `<li>${escapeHtml(line)}</li>`).join("");
  return `<ul class="station-dose-recs" data-station-dose-recs>${items}</ul>`;
}

/** One timed station (warm-up or cool-down) with its evidence citation in small text. */
function stationHtml(
  eyebrow: string,
  step: WarmupStep,
  setLabel: string | undefined,
): string {
  const effort = stationEffort(step);
  const source = step.source
    ? `<p class="station-source">${escapeHtml(step.source)}</p>`
    : "";
  const dose = `
      <p class="session-dose"><span class="session-dose-q">${escapeHtml(step.region)} <span aria-hidden="true">·</span> ${STATION_EFFORT[effort].label}</span> ${doseFigureHtml(`<span data-warmup-left>${step.holdSeconds}</span>`, SECONDS_UNIT_HTML)}</p>
      <p class="dose-note" data-station-effort="${effort}">${STATION_EFFORT[effort].note}</p>
      ${stationDoseRecsHtml(step.extraCues)}
      <p class="rest-cue" data-hold-cue aria-live="polite"></p>
      ${sideSwitchHtml(step)}`;
  const move = displayExerciseName(step.name);
  const exerciseId = warmupStepExerciseId(step);
  const notForMe = eyebrow === "Warmup" ? warmupNotForMeHtml(exerciseId, move) : "";
  return `
    <div class="station-stage swipe-stage" data-swipe-stage="station">
      ${heroHtml({
        phase: eyebrow,
        set: setLabel,
        move,
        dose,
        doodle: doodleMarkup(step.doodlePath, move),
      })}
      <section class="session-read">
        ${summaryHtml(EXERCISE_GRAPH[exerciseId]?.description)}
        ${attentionHtml(step.cues)}
        ${source}
        ${notForMe}
        <p class="hint">Swipe left to finish this one now</p>
      </section>
    </div>
  `;
}

/**
 * Station `index` while it runs; in its gap (timer put the view into rest,
 * index not yet advanced) the rest before the station after it.
 */
function stationOrGapHtml(
  eyebrow: string,
  steps: readonly WarmupStep[],
  index: number,
  state: ViewState,
  withSetLine: boolean,
): string {
  if (state.phase === "rest") {
    return stationGapHtml(steps[index + 1], state);
  }
  const step = steps[index];
  if (!step) {
    throw new Error(`missing station step at index ${index}`);
  }
  const setLabel = withSetLine ? warmupStationSetLabel(steps, index) : undefined;
  return stationHtml(eyebrow, step, setLabel);
}

/** The short rest between two stations: the countdown and the station that comes next. */
function stationGapHtml(next: WarmupStep | undefined, state: ViewState): string {
  const move = next ? displayExerciseName(next.name) : "Next station";
  const doodle = next ? doodleMarkup(next.doodlePath, move, { tight: true }) : "";
  return `
    <div class="rest-stage swipe-stage" data-swipe-stage="rest">
      ${restHeroHtml("Rest", state, { move, doodle })}
    </div>
  `;
}

/**
 * Rest countdown as the hero, read from the floor: the seconds, then the next
 * move's name (and set) as a caption beside its doodle, then the cue slot.
 */
function restHeroHtml(
  eyebrow: string,
  state: ViewState,
  options: { move: string; set?: string; doodle?: string; extra?: string },
): string {
  const doodleBlock = options.doodle
    ? `<div class="rest-next-doodle" aria-hidden="true">${options.doodle}</div>`
    : "";
  const setLine = options.set ? `<p class="rest-next-set">${escapeHtml(options.set)}</p>` : "";
  // Fixed digit box: nothing beside or under it moves as 10 becomes 9.
  const digits = String(Math.max(state.restLeft, 0)).length;
  const extra = options.extra ?? "";
  return `
      <section class="session-hero rest-hero">
        <h1 class="eyebrow session-phase">${eyebrow}</h1>
        <div class="session-dose session-dose--rest">${doseFigureHtml(`<span class="reps" data-rest-left style="--rest-digits: ${digits}">${state.restLeft}</span>`, SECONDS_UNIT_HTML)}</div>
        <div class="rest-next-row">
          <div class="rest-next">
            <p class="rest-next-move">${escapeHtml(options.move)}</p>
            ${setLine}
          </div>
          ${doodleBlock}
        </div>
        <p class="rest-cue" data-rest-cue role="status"></p>
        ${extra}
      </section>`;
}

interface HeroParts {
  /** Phase eyebrow when present ("Warmup", "Cool-down"); omitted on work. */
  phase?: string;
  /** Shared set line ("Set 2 of 3"); same class on warmup and work. */
  set?: string;
  /** Move name, escaped here. */
  move: string;
  /** Dose markup: the big figure and anything that belongs with it. */
  dose: string;
  /** Doodle markup from doodleMarkup, or "" for none. */
  doodle: string;
}

/** Optional phase + shared set line, move name, dose, then the doodle row. */
function heroHtml({ phase, set, move, dose, doodle }: HeroParts): string {
  const frame = doodle ? `<div class="session-frame">${doodle}</div>` : "";
  const phaseHtml = phase
    ? `<p class="eyebrow session-phase">${escapeHtml(phase)}</p>`
    : "";
  const setHtml = set ? `<p class="eyebrow session-set">${escapeHtml(set)}</p>` : "";
  return `
    <section class="session-hero">
      ${phaseHtml}
      ${setHtml}
      <h1 class="session-move">${escapeHtml(move)}</h1>
      ${dose}
      ${frame}
    </section>`;
}

/** Done screen: the work is over; offer the optional cool-down (start or skip). */
function doneHtml(planned: PlannedSession, state: ViewState): string {
  const steps = cooldownSteps(planned);
  const sets = `${state.log.entries.length} sets logged.`;
  if (steps.length === 0) {
    return `
      <section class="session-read">
        <p class="eyebrow">Session done</p>
        <p class="tagline">${sets}</p>
        <button type="button" class="cta" data-cooldown-skip>Finish</button>
      </section>
    `;
  }
  const names = steps.map((step) => escapeHtml(displayExerciseName(step.name))).join(" · ");
  return `
    <div class="cooldown-offer session-read" data-cooldown-offer>
      <p class="eyebrow">Session done · ${sets}</p>
      <h2>${escapeHtml(cooldownOfferLabel(warmupViewSeconds(steps)))}</h2>
      <p class="tagline">Optional stretches for range: ${names}.</p>
      <p class="station-source">Builds range, not a soreness or injury fix (Garber 2011; Herbert 2011; Lauersen 2014).</p>
      <div class="work-actions">
        <button type="button" class="cta" data-cooldown-start>Start</button>
        <div class="work-actions-secondary">
          <button type="button" class="btn-quiet" data-cooldown-skip>Skip</button>
        </div>
      </div>
    </div>
  `;
}

function nextSetReps(state: ViewState, fallback: number): number {
  return state.workState ? prescribedForNextSet(state.workState) : fallback;
}

interface StepperOptions {
  /** "s" for a timed hold, "reps" otherwise: the buttons say which they change. */
  unit: string;
  /** Name for the row; makes it a named group. */
  label?: string;
}

/** Shared − / value / + stepper: the work hero and the rest "Next set reps" row. */
function repsStepperHtml(rowClass: string, valueHtml: string, options: StepperOptions): string {
  const word = options.unit === "s" ? "second" : "rep";
  const group = options.label ? ` role="group" aria-label="${escapeHtml(options.label)}"` : "";
  return `
      <div class="row ${rowClass}"${group}>
        <button type="button" class="rest-step" data-reps-minus aria-label="One fewer ${word}">−</button>
        ${valueHtml}
        <button type="button" class="rest-step" data-reps-plus aria-label="One more ${word}">+</button>
      </div>`;
}

/** Spoken as "seconds", shown as a small "s". */
const SECONDS_UNIT_HTML = `<span class="session-dose-unit" aria-hidden="true">s</span><span class="visually-hidden">seconds</span>`;

/** The big dose number followed by its unit. */
function doseFigureHtml(valueHtml: string, unitHtml: string): string {
  return `<span class="session-dose-fig">${valueHtml}${unitHtml}</span>`;
}

/** "s" for a timed hold, "reps" otherwise; the same rule the plan preview uses. */
function workUnit(item: PlannedWorkItem): string {
  const exercise = EXERCISE_GRAPH[item.exerciseId];
  return exercise !== undefined && resolveExerciseTiming(exercise).effort === "hold" ? "s" : "reps";
}

/** The work dose as the hero: − / big number + unit / +. */
function workDoseHtml(reps: number, unit: string): string {
  const figure = doseFigureHtml(`<span class="reps">${reps}</span>`, `<span class="session-dose-unit">${unit}</span>`);
  return repsStepperHtml("session-dose work-reps-row", figure, { unit });
}

/** Quiet toolbar button: `Label: move` for the aria-label. */
function workAdjustAction(dataAttr: string, label: string, move: string, extra = ""): string {
  return `<button type="button" class="btn-quiet" ${dataAttr}${extra} aria-label="${escapeHtml(label)}: ${escapeHtml(move)}">${label}</button>`;
}

function easierAdjustHtml(available: boolean, move: string): string {
  if (available) {
    return workAdjustAction("data-work-easier", "Easier", move);
  }
  return `${workAdjustAction(
    "data-work-easier",
    "Easier",
    move,
    ` aria-disabled="true" aria-describedby="${EASIER_REASON_ID}"`,
  )}<span class="visually-hidden" id="${EASIER_REASON_ID}">No easier step</span>`;
}

function swapPicksHtml(adjust: WorkAdjustUi): string {
  if (!adjust.swapOpen) {
    return "";
  }
  if (adjust.swapOptions.length === 0) {
    return `<p class="lib-meta" data-work-swap-empty>No other move fits this slot with your gear, joints and exclusions.</p>`;
  }
  const picks = adjust.swapOptions
    .map(
      (option) =>
        `<button type="button" class="btn-quiet" data-work-swap-pick="${escapeHtml(option.id)}">${escapeHtml(option.name)}</button>`,
    )
    .join("");
  return `<div class="session-work-swap" role="group" aria-label="Swap for">${picks}</div>`;
}

function workAdjustStatusHtml(adjust: WorkAdjustUi): string {
  if (!adjust.status) {
    return "";
  }
  return `<p class="session-work-adjust-status" role="status" data-work-adjust-status>${escapeHtml(adjust.status)}</p>`;
}

function workAdjustUndoHtml(adjust: WorkAdjustUi): string {
  if (!adjust.showUndo) {
    return "";
  }
  return `<button type="button" class="btn-quiet" data-work-undo aria-label="Undo exclusion">Undo</button>`;
}

/** Status + Undo when Never again advanced off the work stage (next rest / done / cool-down). */
function pendingAdjustNoticeHtml(adjust: WorkAdjustUi | null, workToolbar: boolean): string {
  if (!adjust?.showUndo || workToolbar) {
    return "";
  }
  return `<div class="session-work-adjust session-work-adjust-pending">${workAdjustStatusHtml(adjust)}${workAdjustUndoHtml(adjust)}</div>`;
}

/** Couldn't finish · Skip set — always on the work stage (#408). */
function workOutcomeActionsHtml(move: string): string {
  return `${workAdjustAction("data-fail-set", "Couldn't finish", move)}${workAdjustAction("data-skip", "Skip set", move)}`;
}

/** Swap · Easier · Skip today · Never again when the adjust model is present. */
function workPlanEditActionsHtml(adjust: WorkAdjustUi, move: string): string {
  return `
        ${workAdjustAction("data-work-swap", "Swap", move, ` aria-pressed="${adjust.swapOpen ? "true" : "false"}"`)}
        ${easierAdjustHtml(adjust.easierAvailable, move)}
        ${workAdjustAction("data-work-skip-today", "Skip today", move)}
        ${workAdjustAction("data-work-never", "Never again", move)}`;
}

/**
 * Toolbar at the end of the scrollable work stage: plan edits (when available),
 * then Couldn't finish · Skip set (#408).
 */
function workAdjustHtml(adjust: WorkAdjustUi | null, move: string): string {
  const planEdits = adjust ? workPlanEditActionsHtml(adjust, move) : "";
  const after = adjust
    ? `${swapPicksHtml(adjust)}${workAdjustStatusHtml(adjust)}${workAdjustUndoHtml(adjust)}`
    : "";
  return `
    <div class="session-work-adjust">
      <div class="session-work-adjust-row">${planEdits}${workOutcomeActionsHtml(move)}</div>
      ${after}
    </div>`;
}

function workHtml(item: PlannedWorkItem, state: ViewState, adjust: WorkAdjustUi | null): string {
  const reps = nextSetReps(state, item.dose.reps);
  const loadKg = state.workState?.addedLoadKg ?? 0;
  const move = displayExerciseName(item.exerciseName);
  const isTimedHold = workUnit(item) === "s";
  const dose = workDoseBlockHtml(item, state, reps, loadKg, isTimedHold);
  const hint = isTimedHold
    ? "Timer runs the hold — Stop to paste time, then Log or Couldn't finish"
    : "Log each set below, or swipe left to log it and rest";
  return `
    <div class="work-stage swipe-stage" data-swipe-stage="work">
      ${heroHtml({
        set: formatSetLabel(state.setIndex, item.dose.sets),
        move,
        dose,
        doodle: doodleMarkup(item.doodlePath, move),
      })}
      <section class="session-read">
        ${summaryHtml(item.summary)}
        ${attentionHtml(item.cues, item.cautions)}
        ${stepsHtml(item)}
        <details class="session-why">
          <summary>Why this dose</summary>
          <p class="reason">${escapeHtml(item.reason)}</p>
        </details>
        <p class="hint">${hint}</p>
      </section>
      ${workAdjustHtml(adjust, move)}
    </div>
  `;
}

function workHoldHeroSeconds(state: ViewState, logSeconds: number): number {
  if (state.holdLiveSeconds > 0) {
    return state.holdLiveSeconds;
  }
  if (state.holdLeft > 0) {
    return state.holdLeft;
  }
  return logSeconds;
}

function workDoseBlockHtml(
  item: PlannedWorkItem,
  state: ViewState,
  reps: number,
  loadKg: number,
  isTimedHold: boolean,
): string {
  const pbUnit: PersonalBestUnit = isTimedHold ? "s" : "reps";
  const pbHtml = personalBestWorkHtml(
    loadMemories()[item.exerciseId]?.bestReps,
    pbUnit,
  );
  const doseFigure = isTimedHold
    ? workHoldDoseHtml(workHoldHeroSeconds(state, reps), reps, pbHtml)
    : workDoseHtml(reps, workUnit(item));
  return `${doseFigure}
      ${isTimedHold ? "" : pbHtml}
      ${doseNoteHtml(item, state.setIndex, reps)}
      ${weightControlsHtml(loadKg, state.addWeightKg)}`;
}

/** Timed work hold: live hero + quiet log stepper + cue line. */
function workHoldDoseHtml(
  liveSeconds: number,
  logSeconds: number,
  afterDoseHtml = "",
): string {
  const logRow = repsStepperHtml(
    "hold-log-row",
    `<span class="rest-reps-value">Log <span class="reps-edit">${logSeconds}</span> <span class="rest-reps-unit">s</span></span>`,
    { unit: "s", label: "Log seconds" },
  );
  return `
      <p class="session-dose">${doseFigureHtml(
        `<span class="reps" data-work-hold-left>${liveSeconds}</span>`,
        SECONDS_UNIT_HTML,
      )}</p>
      ${afterDoseHtml}
      ${logRow}
      <p class="rest-cue" data-hold-cue aria-live="polite"></p>`;
}

function restHtml(planned: PlannedSession, state: ViewState): string {
  const getReady = isGetReadyRest(state);
  const next = restNextPreview(planned, state);
  // Warm-up → work note only; cool-down lead-in keeps the eyebrow alone.
  const getReadyNote =
    getReady && !state.cooldownLeadIn
      ? `<p class="tagline">Easy rest after the ramp: walk, breathe, stay warm.</p>`
      : "";
  return `
    <div class="rest-stage swipe-stage" data-swipe-stage="rest">
      ${restHeroHtml(getReady ? "Get ready" : "Rest", state, {
        move: next.move,
        set: next.set,
        doodle: next.doodle,
        extra: getReadyNote,
      })}
    </div>
  `;
}

/** Next move caption for a rest hero: work set, cool-down lead-in stretch, or fallback. */
function restNextPreview(
  planned: PlannedSession,
  state: ViewState,
): { move: string; doodle: string; set?: string } {
  const item = currentWork(planned, state);
  if (item) {
    const move = displayExerciseName(item.exerciseName);
    return {
      move,
      set: formatSetLabel(state.setIndex, item.dose.sets),
      doodle: doodleMarkup(item.doodlePath, move, { tight: true }),
    };
  }
  if (state.cooldownLeadIn) {
    const step = cooldownSteps(planned)[0];
    if (step) {
      const move = displayExerciseName(step.name);
      return { move, doodle: doodleMarkup(step.doodlePath, move, { tight: true }) };
    }
  }
  return { move: "Next set", doodle: "" };
}
