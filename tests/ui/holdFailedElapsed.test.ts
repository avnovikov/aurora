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

describe("hold Failed logs log seconds (#335 / #369)", () => {
  it("stores log seconds (after Stop paste) as completedReps on muscular_failure", () => {
    const planned = planWithHold();
    const startedAtMs = Date.now() - 20_500;
    const state = workState(planned, startedAtMs);
    state.workState = { ...state.workState!, nextRepsOverride: 20 };
    completeSet(planned, state, "muscular_failure", handlers());
    const entry = state.log.entries[0]!;
    expect(entry.stopReason).toBe("muscular_failure");
    expect(entry.prescribedReps).toBe(45);
    expect(entry.completedReps).toBe(20);
    expect(entry.durationSeconds).toBe(20);
  });

  it("still logs the full prescription when a hold completes", () => {
    const planned = planWithHold();
    const state = workState(planned, Date.now() - 45_000);
    state.holdClockStopped = true;
    state.workState = { ...state.workState!, nextRepsOverride: 45 };
    completeSet(planned, state, "completed", handlers());
    const entry = state.log.entries[0]!;
    expect(entry.completedReps).toBe(45);
    expect(entry.durationSeconds).toBe(45);
  });

  it("Stop-pastes elapsed before Log when the hold clock is still running (#391)", () => {
    const planned = planWithHold();
    const state = workState(planned, Date.now() - 20_500);
    state.holdClockStopped = false;
    const h = handlers();
    h.onHoldStop = vi.fn(() => {
      state.workState = { ...state.workState!, nextRepsOverride: 20 };
      state.holdClockStopped = true;
    });
    completeSet(planned, state, "completed", h);
    expect(h.onHoldStop).toHaveBeenCalledOnce();
    const entry = state.log.entries[0]!;
    expect(entry.stopReason).toBe("completed");
    expect(entry.completedReps).toBe(20);
  });

  it("leaves rep-set Failed on the prescribed reps", () => {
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
    expect(state.log.entries[0]?.completedReps).toBe(item.dose.reps);
  });
});
