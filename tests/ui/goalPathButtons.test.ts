import { describe, expect, it } from "vitest";
import { EXERCISE_GRAPH, PLANNABLE_EXERCISES, requireExercise } from "../../src/data/exerciseGraph";
import { GOAL_PATH_ONLY, GOAL_PATHS, isFurtherOnPath, pathTo, stepsTo } from "../../src/data/goalPaths";
import { DEFAULT_PLAN_QUEUE, templateToStarter } from "../../src/data/seed";
import { EQUIPMENT_IDS, type SessionTemplate, type TemplateSlot } from "../../src/domain/program";
import { tierIndex } from "../../src/domain/skillTier";
import type { ExerciseMemory } from "../../src/domain/types";
import { easierChoice, excludeFromDay, swapChoices, undoExclude } from "../../src/plan/dayEdits";
import { previewDay, previewQueue, type AthleteState } from "../../src/plan/dayPreview";
import { excludeExercise } from "../../src/plan/exclusions";
import { generateBlock } from "../../src/plan/generateBlock";
import { currentRungs, pathForGoal } from "../../src/plan/goalRung";
import { addExerciseToPlanDay } from "../../src/plan/pathPlanActions";
import { getPlanDay, savePlanDays } from "../../src/plan/planDays";
import { buildCurrentReadiness } from "../../src/progress/currentReadiness";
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

describe("days on a goal path stay with the athlete (#443 review)", () => {
  const lead = (day: SessionTemplate, state: AthleteState) => previewDay(day, state)[0]!.exerciseId;
  const planche = (state: AthleteState) => generateBlock({ kind: "skill", target: FULL, context: state, newId: () => "stay" })[0]!;
  const withLead = (day: SessionTemplate, over: Partial<TemplateSlot>): SessionTemplate => ({
    ...day,
    slots: [{ ...day.slots[0]!, ...over }, ...day.slots.slice(1)],
  });

  it("a move swapped in from off the path stays too", () => {
    const state = athlete({ memories: owned("hf_31", "hf_9") });
    for (const pick of ["hf_31", "hf_9"]) {
      const input = workout(state);
      applySwapWork(input, pick);
      expect(redrawn(input)).toBe(pick);
    }
  });

  it("a day saved before goal paths gives the current step, not Full Planche", () => {
    const state = athlete();
    const saved = withLead(planche(state), { exerciseId: FULL, generatedExerciseId: FULL, goalId: undefined });
    expect(lead(saved, state)).toBe("hf_129");
    expect(lead(withLead(saved, { goalId: FULL }), state)).toBe("hf_129");
  });

  it("a move the athlete put there themselves is left alone", () => {
    const state = athlete();
    expect(lead(withLead(planche(state), { exerciseId: TUCK }), state)).toBe(TUCK);
  });

  it("the plan row says what comes next and how to skip ahead", () => {
    const state = athlete();
    expect(previewDay(planche(state), state)[0]!.note).toMatch(/^Next: Straight-Arm Frog Stand, .*Set your level on it in the Library$/);
  });

  it("support never runs ahead of the goal's own slot", () => {
    const state = athlete({ memories: owned("hf_31"), level: "elite" });
    expect(previewDay(planche(state), state).map(({ exerciseId }) => exerciseId)).not.toContain(TUCK);
  });

  it("Never again on an ordinary slot does not bring in a step kept for goals", () => {
    const [day] = generateBlock({ kind: "upper", context: athlete({ level: "advanced" }), newId: () => "area" });
    for (const id of ["hf_20", "hf_62", "hf_61", "hf_33"]) {
      const slot = { ...day!.slots[0]!, exerciseId: id };
      savePlanDays([{ ...day!, slots: [slot, ...day!.slots.slice(1)] }]);
      excludeFromDay({ templateId: day!.id, slotId: slot.id, exerciseId: id, state: athlete() });
      expect(GOAL_PATH_ONLY.has(getPlanDay(day!.id)!.slots[0]!.exerciseId), id).toBe(false);
    }
  });

  it("an ordinary slot never advances into a step kept for goals", () => {
    const [day] = generateBlock({ kind: "upper", context: athlete(), newId: () => "area" });
    const reached = PLANNABLE_EXERCISES.filter(({ id, standards }) => standards && !GOAL_PATH_ONLY.has(id)).flatMap(({ id }) => {
      const shown = lead(withLead(day!, { exerciseId: id, generatedExerciseId: id }), athlete({ memories: owned(id) }));
      return GOAL_PATH_ONLY.has(shown) ? [`${id} -> ${shown}`] : [];
    });
    expect(reached).toEqual([]);
  });

  it("the main slot is never harder than an ordinary goal, at any plan level", () => {
    const tier = (id: string) => tierIndex(requireExercise(id).difficulty!);
    for (const target of [TUCK, "hf_57", "hf_20", "hf_106", "hf_105", "pistol_squat", "shrimp_squat", "pullup"]) {
      const state = athlete({ level: "elite" });
      const days = generateBlock({ kind: "skill", target, context: state, newId: () => "cap" });
      for (const rows of previewQueue(days, state)) {
        expect(tier(rows[0]!.exerciseId), `${target}: ${rows[0]!.exerciseId}`).toBeLessThanOrEqual(tier(target));
      }
    }
  });

  it("losing the gear for a goal step never brings a harder move", () => {
    const state = athlete();
    const [day] = generateBlock({ kind: "skill", target: "hf_130", context: state, newId: () => "rings" });
    const shown = lead(day!, { ...state, equipment: ["body"] });
    expect(tierIndex(requireExercise(shown).difficulty!)).toBeLessThanOrEqual(tierIndex("intermediate"));
  });

  it("Add to the plan refuses rather than adding a step above the athlete", () => {
    const context = athlete({ excluded: ["hf_129"], level: "elite" });
    const add = () => addExerciseToPlanDay({ exercise: requireExercise(FULL), templateId: "tmpl_bars", context });
    expect(add).toThrow(/No step toward Full planche/i);
  });

  it("Progress names the step the plan gives, for every goal and every owned step", () => {
    const wrong = GOAL_PATHS.flatMap((path) => path.goalIds).filter((id) => pathForGoal(id)).flatMap((goal) =>
      pathTo(goal).flatMap((step) => {
        const memories = owned(step);
        const plan = currentRungs(goal, athlete({ memories }))[0]?.exerciseId;
        const templates = [{ ...planche(athlete()), targetExerciseIds: [goal] }];
        const card = buildPlanProgress({ templates, graph: EXERCISE_GRAPH, memories }).cards[0]!;
        const row = buildCurrentReadiness({ templates, graph: EXERCISE_GRAPH, memories }).rows[0]!;
        return card.currentId === plan && row.currentExerciseId === plan ? [] : [`${goal} owning ${step}: ${plan} / ${card.currentId} / ${row.currentExerciseId}`];
      }),
    );
    expect(wrong).toEqual([]);
  });
});
