import { describe, expect, it, vi } from "vitest";
import { EXERCISE_GRAPH } from "../../src/data/exerciseGraph";
import { SESSION_TEMPLATES, templateToStarter } from "../../src/data/seed";
import { resolveExerciseTiming } from "../../src/domain/timing";
import type { Readiness } from "../../src/domain/types";
import { planSession, type PlannedSession } from "../../src/rules/planSession";
import { createEmptyLog } from "../../src/session/setLog";
import { completeSet, type SessionControlHandlers } from "../../src/ui/sessionControls";
import { INITIAL_PULSE } from "../../src/ui/pulseState";
import { initialState } from "../../src/ui/sessionState";
import type { ViewState } from "../../src/ui/sessionTypes";
import { useMemoryStorage } from "../helpers/storage";

useMemoryStorage();

const readiness: Readiness = { sleepQuality: "good", restingHrBpm: 58, painJoints: [] };
const HOLD_ID = "hollow_hold";

function planWithHold(): PlannedSession {
  const template = SESSION_TEMPLATES.find((item) => item.id === "tmpl_legs")!;
  const planned = planSession(readiness, templateToStarter(template), {});
  const hold = EXERCISE_GRAPH[HOLD_ID]!;
  expect(resolveExerciseTiming(hold).effort).toBe("hold");
  planned.work = planned.work.map((item, index) =>
    index === 0
      ? {
          ...item,
          exerciseId: HOLD_ID,
          exerciseName: hold.name,
          dose: { ...item.dose, reps: 45 },
        }
      : item,
  );
  return planned;
}

function workState(planned: PlannedSession, startedAtMs: number): ViewState {
  const state = initialState({ planned, onDone: () => undefined });
  state.phase = "work";
  state.warmupIndex = planned.warmup.length;
  state.workIndex = 0;
  state.setIndex = 1;
  state.workState = {
    slotId: planned.work[0]!.slotId,
    exerciseId: HOLD_ID,
    setIndex: 1,
    prescribedReps: 45,
    addedLoadKg: 0,
    setStartedAtMs: startedAtMs,
  };
  state.log = createEmptyLog();
  state.pulse = { ...INITIAL_PULSE };
  return state;
}

function handlers(): SessionControlHandlers {
  return {
    onPaint: vi.fn(),
    onStartRest: vi.fn((_voice, onDone) => onDone()),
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
  };
}

describe("what a hold set saves (#335 / #457)", () => {
  it("Log saves the Log field while the clock is still running (#457)", () => {
    const planned = planWithHold();
    const state = workState(planned, Date.now() - 61_000);
    const h = handlers();
    completeSet(planned, state, "completed", h);
    expect(state.log.entries[0]?.completedReps).toBe(45);
    expect(h.onHoldStop).not.toHaveBeenCalled();
  });

  it.each([61, 30])("Log saves the Log field after Stop froze the clock at %i s (#457)", (held) => {
    const planned = planWithHold();
    const state = workState(planned, Date.now() - held * 1000);
    state.holdClockStopped = true;
    state.holdLiveSeconds = held;
    completeSet(planned, state, "completed", handlers());
    expect(state.log.entries[0]?.completedReps).toBe(45);
    expect(state.workState?.prescribedReps).toBe(45);
  });

  it("Couldn't finish saves 0 and keeps the seconds on screen for the next set (#457)", () => {
    const planned = planWithHold();
    const state = workState(planned, Date.now() - 20_500);
    completeSet(planned, state, "muscular_failure", handlers());
    expect(state.log.entries[0]).toMatchObject({ stopReason: "muscular_failure", prescribedReps: 45, completedReps: 0 });
    expect(state.workState?.prescribedReps).toBe(45);
  });

  it("saves 0 for a rep set that couldn't be finished too", () => {
    const template = SESSION_TEMPLATES.find((item) => item.id === "tmpl_legs")!;
    const planned = planSession(readiness, templateToStarter(template), {});
    const item = planned.work[0]!;
    expect(resolveExerciseTiming(EXERCISE_GRAPH[item.exerciseId]!).effort).toBe("reps");
    const state = initialState({ planned, onDone: () => undefined });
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
      setStartedAtMs: Date.now() - 30_000,
    };
    state.log = createEmptyLog();
    state.pulse = { ...INITIAL_PULSE };
    completeSet(planned, state, "muscular_failure", handlers());
    expect(state.log.entries[0]?.completedReps).toBe(0);
  });
});
