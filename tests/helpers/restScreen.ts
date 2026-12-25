/** Shared fixtures for rest-screen tests: plans, rest states, handler stubs, a mounted shell. */
import { expect, vi } from "vitest";
import { SESSION_TEMPLATES, templateToStarter } from "../../src/data/seed";
import type { Readiness } from "../../src/domain/types";
import { planSession, type PlannedSession } from "../../src/rules/planSession";
import { createEmptyLog } from "../../src/session/setLog";
import { shellHtml } from "../../src/ui/sessionChalk";
import type { SessionControlHandlers } from "../../src/ui/sessionControls";
import { INITIAL_PULSE } from "../../src/ui/pulseState";
import { initialState } from "../../src/ui/sessionState";
import type { ViewState } from "../../src/ui/sessionTypes";

const readiness: Readiness = { sleepQuality: "good", restingHrBpm: 58, painJoints: [] };

export function planLegs(): PlannedSession {
  const template = SESSION_TEMPLATES.find((item) => item.id === "tmpl_legs")!;
  return planSession(readiness, templateToStarter(template), {});
}

export function baseState(planned: PlannedSession): ViewState {
  const state = initialState({ planned, onDone: () => undefined });
  state.log = createEmptyLog();
  state.pulse = { ...INITIAL_PULSE };
  return state;
}

/** Set 1 of the first exercise, warm-up done. */
export function workView(planned: PlannedSession): ViewState {
  const state = baseState(planned);
  const item = planned.work[0]!;
  state.phase = "work";
  state.warmupIndex = planned.warmup.length;
  state.workIndex = 0;
  state.setIndex = 1;
  state.workState = {
    slotId: item.slotId,
    exerciseId: item.exerciseId,
    setIndex: 1,
    prescribedReps: item.dose.reps,
    addedLoadKg: 0,
  };
  return state;
}

/** Rest after set 1 of the first exercise: the next set is set 2. */
export function workRest(planned: PlannedSession): ViewState {
  const state = workView(planned);
  state.phase = "rest";
  state.setIndex = 2;
  state.restLeft = 90;
  state.workState = { ...state.workState!, setIndex: 2 };
  return state;
}

/** The gap after the first warm-up station that has one. */
export function warmupGap(planned: PlannedSession): ViewState {
  const state = baseState(planned);
  const index = planned.warmup.findIndex((step) => step.gapSecondsAfter > 0);
  expect(index).toBeGreaterThan(-1);
  state.phase = "rest";
  state.warmupIndex = index;
  state.restLeft = planned.warmup[index]!.gapSecondsAfter;
  return state;
}

export function handlers(over: Partial<SessionControlHandlers> = {}): SessionControlHandlers {
  return {
    onPaint: vi.fn(),
    onStartRest: vi.fn(),
    onBeginWorkSet: vi.fn(),
    onFinishExercise: vi.fn(),
    onSkipRest: vi.fn(),
    onFinishStation: vi.fn(),
    onWarmupNotForMe: vi.fn(),
    onWorkSwap: vi.fn(),
    onWorkEasier: vi.fn(),
    onWorkSkipToday: vi.fn(),
    onWorkNever: vi.fn(),
    onWorkSwapPick: vi.fn(),
    onWorkUndo: vi.fn(),
    onWorkSetEnding: vi.fn(),
    onHoldStop: vi.fn(),
    onHoldPauseToggle: vi.fn(),
    onStationPauseToggle: vi.fn(),
    onSlowSetArmed: vi.fn(),
    onFinishAll: vi.fn(),
    onStartCooldown: vi.fn(),
    onSkipCooldown: vi.fn(),
    onPulseLostSim: vi.fn(),
    onPulseBpm: vi.fn(),
    onPulseDisconnected: vi.fn(),
    ...over,
  };
}

export function mount(planned: PlannedSession, state: ViewState): HTMLElement {
  const root = document.createElement("div");
  root.innerHTML = shellHtml(planned, state);
  return root;
}


/** The bits of the rest screen the rest timer paints: seconds, cue, stepper. */
export function restDom(): HTMLElement {
  const root = document.createElement("div");
  root.innerHTML = `<span data-rest-left></span><p data-rest-cue role="status"></p>
    <button data-reps-minus></button><button data-reps-plus></button>`;
  return root;
}
