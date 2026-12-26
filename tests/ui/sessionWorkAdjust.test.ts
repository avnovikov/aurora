import { describe, expect, it } from "vitest";
import { DEFAULT_PLAN_QUEUE, SESSION_TEMPLATES, templateToStarter } from "../../src/data/seed";
import type { Readiness } from "../../src/domain/types";
import { requireExercise } from "../../src/data/exerciseGraph";
import { displayExerciseName } from "../../src/library/displayName";
import { easierChoice, undoExclude } from "../../src/plan/dayEdits";
import { excludeExercise, loadExcluded } from "../../src/plan/exclusions";
import type { AthleteState } from "../../src/plan/dayPreview";
import { resolveTemplate, slotExerciseOverride } from "../../src/plan/templates";
import { planSession, type PlannedSession } from "../../src/rules/planSession";
import { substitutesFor } from "../../src/safety/suitableExercise";
import {
  applyEasierWork,
  applyNeverAgainWork,
  applySkipToday,
  applySwapWork,
  dayExerciseIds,
  replaceWorkMove,
} from "../../src/ui/sessionWorkAdjust";
import { useMemoryStorage } from "../helpers/storage";

useMemoryStorage(() => ({ "aurora.poc.planQueue.v1": JSON.stringify(DEFAULT_PLAN_QUEUE) }));

const readiness: Readiness = { sleepQuality: "good", restingHrBpm: 58, painJoints: [] };

function athlete(over: Partial<AthleteState> = {}): AthleteState {
  return {
    memories: {},
    history: [],
    jointHistory: [],
    equipment: ["body", "bar"],
    excluded: [],
    deloadActive: false,
    ...over,
  };
}

function planLegs(): PlannedSession {
  const template = SESSION_TEMPLATES.find((item) => item.id === "tmpl_legs")!;
  return planSession(readiness, templateToStarter(template), {});
}

describe("dayExerciseIds", () => {
  it("lists other work moves, not the current slot", () => {
    const planned = planLegs();
    const ids = dayExerciseIds(planned, 0);
    expect(ids).not.toContain(planned.work[0]!.exerciseId);
    expect(ids).toEqual(planned.work.slice(1).map((item) => item.exerciseId));
  });
});

describe("replaceWorkMove", () => {
  it("rewrites identity to the new exercise and keeps the slot id", () => {
    const planned = planLegs();
    const item = planned.work[0]!;
    const next = replaceWorkMove(item, "bodyweight_squat", {
      planned,
      workIndex: 0,
      athlete: athlete(),
    });
    expect(next.slotId).toBe(item.slotId);
    expect(next.exerciseId).toBe("bodyweight_squat");
    expect(next.exerciseName.toLowerCase()).toContain("squat");
    expect(next.dose.sets).toBeGreaterThan(0);
  });

  it("doses a first-time easier ladder move from a fresh elite cousin (#429)", () => {
    const planned = planLegs();
    const item = { ...planned.work[0]!, dose: { ...planned.work[0]!.dose, targetRir: 2 } };
    const now = new Date();
    const tipAt = new Date(now.getTime() - 86_400_000).toISOString();
    const next = replaceWorkMove(item, "ntc_glute_bridge_march", {
      planned,
      workIndex: 0,
      athlete: athlete({
        level: "intermediate",
        memories: {
          hf_87: {
            exerciseId: "hf_87",
            sessionsAtStandard: 0,
            sessionsBelowFloor: 0,
            lastAddedLoadKg: 0,
            weakLinkSessionsRemaining: 0,
            bestReps: 50,
            loggedTier: "elite",
            lastSessionAt: tipAt,
          },
        },
      }),
    });
    expect(next.exerciseId).toBe("ntc_glute_bridge_march");
    // Cousin fraction 50/54 mapped onto march elite 83, minus RIR 2, uncapped.
    expect(next.dose.reps).toBe(75);
  });
});

describe("applyEasierWork", () => {
  it("writes the Plan slot and returns a rewritten live item", () => {
    const planned = planLegs();
    const state = athlete();
    const index = planned.work.findIndex((item, workIndex) =>
      easierChoice(item.exerciseId, state, dayExerciseIds(planned, workIndex)),
    );
    expect(index).toBeGreaterThanOrEqual(0);
    const before = planned.work[index]!;
    const pick = easierChoice(before.exerciseId, state, dayExerciseIds(planned, index))!;
    const result = applyEasierWork({ planned, workIndex: index, athlete: state });
    expect(result.finishExercise).toBe(false);
    expect(result.status).toMatch(/^Easier:/);
    expect(result.planned.work[index]!.exerciseId).toBe(pick.id);
    expect(resolveTemplate(planned.programId).slots.find((slot) => slot.id === before.slotId)!.exerciseId).toBe(pick.id);
  });

  it("says there is no easier step for the displayed move and leaves the row unchanged", () => {
    const planned = planLegs();
    const state = athlete();
    const index = planned.work.findIndex((item, workIndex) =>
      easierChoice(item.exerciseId, state, dayExerciseIds(planned, workIndex)) === undefined,
    );
    expect(index).toBeGreaterThanOrEqual(0);
    const before = planned.work[index]!;
    const result = applyEasierWork({ planned, workIndex: index, athlete: state });
    expect(result.finishExercise).toBe(false);
    expect(result.unchanged).toBe(true);
    expect(result.status).toBe(
      `No easier step for ${displayExerciseName(requireExercise(before.exerciseId).name)}`,
    );
    expect(result.planned.work[index]!.exerciseId).toBe(before.exerciseId);
  });
});

describe("applySwapWork", () => {
  it("puts the picked move on the Plan slot and in the live item", () => {
    const planned = planLegs();
    const item = planned.work[0]!;
    const result = applySwapWork({ planned, workIndex: 0, athlete: athlete() }, "bodyweight_squat");
    expect(result.finishExercise).toBe(false);
    expect(result.planned.work[0]!.exerciseId).toBe("bodyweight_squat");
    expect(result.status).toMatch(/Swapped to/i);
    expect(resolveTemplate(planned.programId).slots.find((slot) => slot.id === item.slotId)!.exerciseId).toBe(
      "bodyweight_squat",
    );
  });
});

describe("applySkipToday", () => {
  it("asks to finish the exercise without touching exclusions", () => {
    const before = loadExcluded();
    const result = applySkipToday();
    expect(result.finishExercise).toBe(true);
    expect(result.status).toMatch(/Skipped for today/i);
    expect(loadExcluded()).toEqual(before);
  });
});

describe("applyNeverAgainWork", () => {
  it("excludes the move and substitutes when one fits", () => {
    const planned = planLegs();
    const item = planned.work.find((row) => row.exerciseId === "nordic_curl") ?? planned.work[0]!;
    const index = planned.work.indexOf(item);
    const result = applyNeverAgainWork({ planned, workIndex: index, athlete: athlete() });
    expect(loadExcluded()).toContain(item.exerciseId);
    expect(result.undo).toBeDefined();
    expect(result.finishExercise).toBe(false);
    expect(result.planned.work[index]!.exerciseId).not.toBe(item.exerciseId);
    expect(result.status).toMatch(/Excluded:/);
    undoExclude(result.undo!);
    expect(loadExcluded()).not.toContain(item.exerciseId);
  });

  it("Undo restores exclusion and the Plan slot after a substitute", () => {
    const planned = planLegs();
    const item = planned.work.find((row) => row.exerciseId === "nordic_curl") ?? planned.work[0]!;
    const index = planned.work.indexOf(item);
    const beforeSlot = resolveTemplate(planned.programId).slots.find((slot) => slot.id === item.slotId)!.exerciseId;
    const result = applyNeverAgainWork({ planned, workIndex: index, athlete: athlete() });
    expect(result.undo).toBeDefined();
    undoExclude(result.undo!);
    expect(loadExcluded()).not.toContain(item.exerciseId);
    const afterSlot = resolveTemplate(planned.programId).slots.find((slot) => slot.id === item.slotId)!.exerciseId;
    expect(afterSlot).toBe(beforeSlot);
    expect(slotExerciseOverride(planned.programId, item.slotId)).toBeUndefined();
  });

  it("finishes the exercise with Undo when no substitute fits", () => {
    const planned = planLegs();
    const item = planned.work[0]!;
    const blockers = substitutesFor(requireExercise(item.exerciseId), [], ["body", "bar"], []).map(
      (exercise) => exercise.id,
    );
    for (const id of blockers) {
      excludeExercise(id);
    }
    const result = applyNeverAgainWork({
      planned,
      workIndex: 0,
      athlete: athlete({ excluded: loadExcluded() }),
    });
    expect(result.finishExercise).toBe(true);
    expect(result.undo).toBeDefined();
    expect(result.status).toMatch(/No substitute fits/);
    expect(loadExcluded()).toContain(item.exerciseId);
    undoExclude(result.undo!);
    expect(loadExcluded()).not.toContain(item.exerciseId);
  });
});
