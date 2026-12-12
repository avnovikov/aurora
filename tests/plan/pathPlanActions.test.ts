import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EXERCISE_GRAPH } from "../../src/data/exerciseGraph";
import { buildChainIds } from "../../src/progress/chainMap";
import {
  addExerciseToPlanDay,
  generatePlanTowardExercise,
} from "../../src/plan/pathPlanActions";
import { getPlanDay } from "../../src/plan/planDays";
import { loadPlanQueue, savePlanQueue } from "../../src/plan/queue";
import type { StepContext } from "../../src/plan/ladderSteps";
import {
  resetTemplateOverridesForTests,
  resolveTemplate,
} from "../../src/plan/templates";

function firstExerciseWithPath() {
  const withPath = Object.values(EXERCISE_GRAPH).find(
    (item) => item.easierId || item.harderId,
  );
  if (!withPath) {
    throw new Error("Expected at least one chained exercise in the graph");
  }
  return withPath;
}

function athleteContext(over: Partial<StepContext> = {}): StepContext {
  return {
    memories: {},
    jointHistory: [],
    excluded: [],
    equipment: ["body", "bar", "rings", "parallettes", "pullup_bar", "box", "bench"],
    ...over,
  };
}

function daySlotNames(dayId: string): string[] {
  const day = getPlanDay(dayId);
  expect(day).toBeTruthy();
  return day!.slots.map(
    (slot) => EXERCISE_GRAPH[slot.exerciseId]?.name ?? slot.exerciseId,
  );
}

describe("path plan actions", () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    });
    resetTemplateOverridesForTests();
    savePlanQueue({
      items: ["tmpl_legs", "tmpl_skill_hs", "tmpl_bars", "tmpl_abs"],
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("adds a level-appropriate step into the chosen plan day", () => {
    const exercise = firstExerciseWithPath();
    const result = addExerciseToPlanDay({
      templateId: "tmpl_skill_hs",
      exercise,
      memory: { skillTier: "beginner" },
      context: athleteContext({ level: "beginner" }),
      random: () => 0,
    });
    const template = resolveTemplate("tmpl_skill_hs");
    const slot = template.slots.find((item) => item.id === result.slotId);
    expect(slot?.exerciseId).toBe(result.exerciseId);
    expect(result.message).toMatch(/Added/);
  });

  it("generates a three-day skill block from plan level intermediate with no memory (#379)", () => {
    const exercise = EXERCISE_GRAPH.hf_34!;
    const result = generatePlanTowardExercise({
      exercise,
      queue: loadPlanQueue(),
      // Plan Intermediate from settings → context.level via loadAthleteState
      context: athleteContext({ level: "intermediate" }),
      // No Library declared tier — dosing must come from context.level alone
    });

    expect(result.dayIds).toHaveLength(3);
    expect(result.queue.items).toEqual(expect.arrayContaining(result.dayIds));
    expect(result.message).toMatch(/Added 3 days/);

    const dayA = getPlanDay(result.dayIds[0]!);
    expect(dayA?.block?.letter).toBe("A");
    expect(dayA?.block?.targetExerciseId).toBe("hf_34");

    const lead = dayA?.slots[0]?.exerciseId;
    expect(lead).toBe("hf_31"); // Planche Lean at intermediate
    expect(result.workingExerciseId).toBe("hf_31");
    expect(EXERCISE_GRAPH[lead!]?.name).toMatch(/Planche Lean/i);

    const dayNames = daySlotNames(result.dayIds[0]!);
    expect(dayNames.join(" | ")).not.toMatch(/Wall Push-Up/i);
  });
});

describe("planche ladder chain (#379)", () => {
  it("does not walk Planche Lean into the push-up chain", () => {
    expect(EXERCISE_GRAPH.hf_31?.easierId).toBeUndefined();
    const chain = buildChainIds("hf_34", EXERCISE_GRAPH);
    expect(chain).not.toContain("hf_1");
    expect(chain).not.toContain("hf_2");
    expect(chain).toContain("hf_31");
    expect(chain).toContain("hf_34");
  });
});
