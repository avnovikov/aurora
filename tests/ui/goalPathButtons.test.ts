import { describe, expect, it } from "vitest";
import { EXERCISE_GRAPH, requireExercise } from "../../src/data/exerciseGraph";
import { GOAL_PATHS, isFurtherOnPath, pathTo, stepsTo } from "../../src/data/goalPaths";
import { DEFAULT_PLAN_QUEUE, templateToStarter } from "../../src/data/seed";
import { EQUIPMENT_IDS } from "../../src/domain/program";
import type { ExerciseMemory } from "../../src/domain/types";
import { easierChoice, swapChoices, undoExclude } from "../../src/plan/dayEdits";
import { previewDay, type AthleteState } from "../../src/plan/dayPreview";
import { excludeExercise } from "../../src/plan/exclusions";
import { generateBlock } from "../../src/plan/generateBlock";
import { getPlanDay, savePlanDays } from "../../src/plan/planDays";
import { emptyMemory } from "../../src/progress/levelEvidence";
import { buildPlanProgress } from "../../src/progress/planProgress";
import { planSession } from "../../src/rules/planSession";
import { applyEasierWork, applyNeverAgainWork, applySwapWork, type WorkAdjustInput } from "../../src/ui/sessionWorkAdjust";
import { useMemoryStorage } from "../helpers/storage";

useMemoryStorage(() => ({ "aurora.poc.planQueue.v1": JSON.stringify(DEFAULT_PLAN_QUEUE) }));

const FROG = "ntc_straight_arm_frog_stand";
const TUCK = "hf_32";
const ADVANCED_TUCK = "ntc_advanced_tuck_planche";
const STRADDLE = "hf_33";
const FULL = "hf_34";

const owned = (...ids: string[]): Record<string, ExerciseMemory> =>
  Object.fromEntries(ids.map((id) => [id, { ...emptyMemory(id), loggedTier: "advanced" as const, bestReps: requireExercise(id).standards!.advanced }]));
const athlete = (over: Partial<AthleteState> = {}): AthleteState => ({
  memories: {},
  history: [],
  jointHistory: [],
  equipment: [...EQUIPMENT_IDS],
  excluded: [],
  deloadActive: false,
  ...over,
});

/** Day A of a Full Planche block, saved, as a workout in progress. */
function workout(state: AthleteState): WorkAdjustInput {
  const days = generateBlock({ kind: "skill", target: FULL, context: state, newId: () => "buttons" });
  savePlanDays(days);
  const planned = planSession({ sleepQuality: "good", restingHrBpm: 58, painJoints: [] }, templateToStarter(days[0]!), state.memories);
  return { planned, workIndex: 0, athlete: state };
}
const redrawn = (input: WorkAdjustInput) => previewDay(getPlanDay(input.planned.programId)!, input.athlete)[0]!.exerciseId;

describe("workout buttons on a goal path (#443)", () => {
  it("Easier takes the step just below, already owned, and the plan keeps it", () => {
    const input = workout(athlete({ memories: owned(TUCK) }));
    expect(input.planned.work[0]!.exerciseId).toBe(ADVANCED_TUCK);
    const { planned } = applyEasierWork(input);
    expect(planned.work[0]).toMatchObject({ exerciseId: TUCK, label: "Toward Full Planche" });
    expect(redrawn(input)).toBe(TUCK);
  });

  it("a step swapped in by hand stays, even when it is owned", () => {
    const input = workout(athlete({ memories: owned(TUCK) }));
    expect(applySwapWork(input, TUCK).planned.work[0]!.exerciseId).toBe(TUCK);
    expect(redrawn(input)).toBe(TUCK);
  });

  it("Easier leads from every step to the one before it", () => {
    const wrong = GOAL_PATHS.flatMap((path) =>
      path.goalIds.flatMap((goal) =>
        stepsTo(path, goal).flatMap((id, index, steps) =>
          index > 0 && easierChoice(id, athlete(), [], true)?.id !== steps[index - 1] ? [`${goal}: ${id}`] : [],
        ),
      ),
    );
    expect(wrong).toEqual([]);
  });

  it("Swap never offers a later step before an equal or easier one", () => {
    for (const id of new Set(GOAL_PATHS.flatMap((path) => [...path.rungs, ...path.goalIds]))) {
      const later = swapChoices(id, athlete()).map((choice) => isFurtherOnPath(choice.id, id));
      expect(later.lastIndexOf(false), id).toBeLessThan(later.includes(true) ? later.indexOf(true) : Infinity);
    }
  });

  it("Swap on Straddle Planche puts Advanced Tuck ahead of Full Planche", () => {
    const ids = swapChoices(STRADDLE, athlete({ memories: owned(ADVANCED_TUCK) })).map(({ id }) => id);
    expect(ids).toContain(ADVANCED_TUCK);
    expect(ids.slice(0, ids.indexOf(ADVANCED_TUCK))).not.toContain(FULL);
  });

  it("Never again steps down the path, and Undo restores the slot exactly", () => {
    const input = workout(athlete({ memories: owned(ADVANCED_TUCK) }));
    const before = getPlanDay(input.planned.programId)!.slots[0];
    expect(input.planned.work[0]!.exerciseId).toBe(STRADDLE);
    const result = applyNeverAgainWork(input);
    expect(result.planned.work[0]!.exerciseId).toBe(ADVANCED_TUCK);
    undoExclude(result.undo!);
    expect(getPlanDay(input.planned.programId)!.slots[0]).toEqual(before);
  });

  it("a goal step excluded later is planned as the step below it, not as a harder one", () => {
    const input = workout(athlete({ memories: owned(ADVANCED_TUCK) }));
    excludeExercise(STRADDLE);
    expect(previewDay(getPlanDay(input.planned.programId)!, { ...input.athlete, excluded: [STRADDLE] })[0]!.exerciseId).toBe(ADVANCED_TUCK);
  });
});

describe("Progress on a goal path (#443)", () => {
  it("shows the planner's step and counts what is left on the path", () => {
    const state = athlete();
    const days = generateBlock({ kind: "skill", target: FULL, context: state, newId: () => "card" });
    const card = buildPlanProgress({ templates: days, graph: EXERCISE_GRAPH, memories: {} }).cards.find(({ targetId }) => targetId === FULL)!;
    expect(card).toMatchObject({ nextId: FROG, stepsToTarget: pathTo(FULL).length - 1 });
  });
});
