import { describe, expect, it } from "vitest";
import { PLANNABLE_EXERCISES, requireExercise } from "../../src/data/exerciseGraph";
import { GOAL_PATHS, stepsTo } from "../../src/data/goalPaths";
import { EQUIPMENT_IDS, type SessionTemplate } from "../../src/domain/program";
import { SKILL_TIERS } from "../../src/domain/skillTier";
import type { ExerciseMemory, SkillTier } from "../../src/domain/types";
import { previewQueue, type AthleteState } from "../../src/plan/dayPreview";
import { generateBlock } from "../../src/plan/generateBlock";
import { currentRungs, pathForGoal } from "../../src/plan/goalRung";
import { emptyMemory } from "../../src/progress/levelEvidence";
import { templateToStarter } from "../../src/data/seed";
import { planSession } from "../../src/rules/planSession";
import { useMemoryStorage } from "../helpers/storage";

useMemoryStorage(() => ({}));

type Memories = Record<string, ExerciseMemory>;

const LEVELS = SKILL_TIERS.filter((tier) => tier !== "novice");
const GOALS = PLANNABLE_EXERCISES.filter(({ id, difficulty }) => difficulty === "elite" && pathForGoal(id)).map(({ id }) => id);

const owned = (...ids: string[]): Memories =>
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

const block = (target: string, state: AthleteState): SessionTemplate[] =>
  generateBlock({ kind: "skill", target, context: state, newId: () => "goal" });
const mainMoves = (target: string, state: AthleteState): string[] =>
  previewQueue(block(target, state), state).map((rows) => rows[0]!.exerciseId);
const rungIds = (goal: string, memories: Memories = {}, over: Partial<AthleteState> = {}): string[] =>
  currentRungs(goal, athlete({ memories, ...over })).map(({ exerciseId }) => exerciseId);

const GREEN = { sleepQuality: "good" as const, restingHrBpm: 58, painJoints: [] };

const CROW = "hf_129";
const FROG = "ntc_straight_arm_frog_stand";
const TUCK = "hf_32";
const ADVANCED_TUCK = "ntc_advanced_tuck_planche";

describe("the current step toward a goal (#443)", () => {
  it("is the first step with nothing logged, at every plan level", () => {
    for (const level of LEVELS) {
      expect(mainMoves("hf_34", athlete({ level }))).toEqual([CROW, CROW, CROW]);
    }
  });

  it("is the step after the highest owned one, with the step below it on day B", () => {
    expect(mainMoves("hf_34", athlete({ memories: owned(CROW) }))).toEqual([FROG, CROW, FROG]);
    expect(mainMoves("hf_34", athlete({ memories: owned(TUCK) }))).toEqual([ADVANCED_TUCK, TUCK, ADVANCED_TUCK]);
  });

  it("moves up at once when the athlete sets their level on a move", () => {
    const declared = (tier: SkillTier): Memories => ({ [TUCK]: { ...emptyMemory(TUCK), declaredTier: tier } });
    expect(rungIds("hf_34", declared("advanced"))).toEqual([ADVANCED_TUCK]);
    expect(rungIds("hf_34", declared("intermediate"))).toEqual([TUCK]);
    expect(rungIds("hf_34", declared("beginner"))).toEqual([CROW]);
    expect(rungIds("hf_34", { [TUCK]: { ...emptyMemory(TUCK), planTier: "elite" } })).toEqual([CROW]);
  });

  it("is the goal itself once the step before it is owned", () => {
    expect(mainMoves("hf_34", athlete({ memories: owned("ntc_half_lay_planche") }))[0]).toBe("hf_34");
    expect(block("hf_34", athlete({ memories: owned("ntc_half_lay_planche") }))[0]!.slots[0]!.label).toBe("Full Planche");
  });

  it("trains a missing prerequisite at its own current step, a second one on day C", () => {
    expect(rungIds("hf_35")).toEqual([CROW]);
    expect(rungIds("hf_35", owned(TUCK))).toEqual(["ntc_tuck_planche_push_up"]);
    const state = athlete({ memories: owned("ntc_rings_turned_out_support") });
    expect(rungIds("hf_130", state.memories)).toEqual(["hf_153", "scapular_pull", CROW, "wger_2691"]);
    const [a, , c] = mainMoves("hf_130", state);
    expect([a, c]).toEqual(["hf_153", "scapular_pull"]);
  });

  it("steps down, never up, when gear or exclusions rule the step out", () => {
    expect(rungIds("hf_34", owned(TUCK), { excluded: [ADVANCED_TUCK] })).toEqual([TUCK]);
    const noBar = { equipment: ["body" as const] };
    expect(rungIds("hf_58", {}, noBar)).toEqual([]);
    const slots = block("hf_58", athlete(noBar)).flatMap((day) => day.slots);
    expect(slots.some(({ goalId }) => goalId)).toBe(false);
  });

  it("does not skip a prerequisite the athlete has no gear for", () => {
    expect(rungIds("muscle_up", owned("pullup"), { equipment: ["body", "bar"] })).toEqual(["pullup"]);
  });

  it("never gives a shoulder history the end-range back lever steps", () => {
    const jointHistory = [{ joint: "shoulder" as const, kind: "dislocation" as const, side: "left" as const }];
    expect(rungIds("hf_62", {}, { jointHistory: jointHistory as never })).toEqual([]);
  });
});

describe("every elite goal, plan level and stage (#443)", () => {
  /** Everything owned up to and including `count` steps, with what the next step asks for. */
  const stage = (goal: string, count: number): Memories => {
    const path = pathForGoal(goal)!;
    const steps = stepsTo(path, goal);
    return owned(...steps.slice(0, count), ...(path.requires?.[steps[count]!] ?? []));
  };

  it.each(LEVELS)("at plan level %s, trains exactly the current step and the one below", (level) => {
    const wrong = GOALS.flatMap((goal) => {
      const steps = stepsTo(pathForGoal(goal)!, goal);
      return steps.slice(1).flatMap((_, index) => {
        const got = mainMoves(goal, athlete({ level, memories: stage(goal, index + 1) }));
        const want = [steps[index + 1], steps[index], steps[index + 1]];
        return got.join() === want.join() ? [] : [`${goal} stage ${index + 1}: ${got.join(" / ")}, wanted ${want.join(" / ")}`];
      });
    });
    expect(wrong).toEqual([]);
  });

  it("with nothing logged, the plan level never changes the main moves", () => {
    for (const goal of GOALS) {
      const byLevel = LEVELS.map((level) => mainMoves(goal, athlete({ level })).join());
      expect(new Set(byLevel).size, `${goal}: ${byLevel.join(" | ")}`).toBe(1);
    }
  });

  it("starts every goal on something below elite", () => {
    const tooHard = GOALS.filter((goal) => mainMoves(goal, athlete()).some((id) => requireExercise(id).difficulty === "elite"));
    expect(tooHard).toEqual([]);
  });

  it("covers every elite skill that has a path", () => {
    expect(GOAL_PATHS.flatMap((path) => path.goalIds).filter((id) => requireExercise(id).difficulty === "elite" && !GOALS.includes(id))).toEqual([]);
  });
});

describe("a goal day", () => {
  it("swaps in supporting moves within the athlete's level and keeps the opposite direction", () => {
    const [day] = block("hf_34", athlete({ level: "advanced" }));
    const ids = day!.slots.map(({ exerciseId }) => exerciseId);
    expect(ids).toEqual(expect.arrayContaining(["hf_31", "hf_9"]));
    expect(day!.slots.some(({ pattern }) => pattern.endsWith("_pull"))).toBe(true);
    const beginner = block("hf_34", athlete({ level: "beginner" }))[0]!.slots.map(({ exerciseId }) => exerciseId);
    expect(beginner).not.toContain("hf_9");
  });

  it("names the next step, and says how to skip ahead until something is logged", () => {
    const note = (state: AthleteState): string => {
      const [day] = block("hf_34", state);
      return planSession(GREEN, templateToStarter(day!), state.memories).work[0]!.reason;
    };
    expect(note(athlete())).toContain("Next: Straight-Arm Frog Stand, after 2 good sessions and at least 6 weeks. Already past this? Set your level");
    const logged = { [CROW]: { ...emptyMemory(CROW), bestReps: 5, lastReps: 5 } };
    expect(note(athlete({ memories: logged }))).not.toContain("Already past this?");
  });
});
