import { describe, expect, it } from "vitest";
import { DEFAULT_PLAN_QUEUE } from "../../src/data/seed";
import { replenishBlockOnQueue } from "../../src/plan/blockActions";
import { generateBlock, generateBlockLetterDay } from "../../src/plan/generateBlock";
import type { StepContext } from "../../src/plan/ladderSteps";
import { getPlanDay, savePlanDays } from "../../src/plan/planDays";
import { completeNext } from "../../src/plan/queue";
import type { SessionTemplate } from "../../src/domain/program";
import { useMemoryStorage } from "../helpers/storage";

const ctx = (over: Partial<StepContext> = {}): StepContext => ({
  memories: {},
  jointHistory: [],
  excluded: [],
  equipment: ["body", "bar", "rings", "parallettes", "bands"],
  ...over,
});

useMemoryStorage(() => ({ "aurora.poc.planQueue.v1": JSON.stringify(DEFAULT_PLAN_QUEUE) }));

function strengthIds(day: SessionTemplate): string[] {
  return day.slots.filter((slot) => !slot.pinned).map((slot) => slot.exerciseId);
}

describe("block sibling planned avoid (#344)", () => {
  it("seeds letter-day picks from blockPlannedExerciseIds (not an empty set)", () => {
    const [dayA] = generateBlock({
      kind: "lower",
      context: ctx(),
      newId: () => "seed1",
    });
    const planned = new Set(strengthIds(dayA!));

    const ignored = generateBlockLetterDay({
      finished: dayA!,
      context: ctx(),
      letter: "A",
      newId: () => "clone",
    });
    const aware = generateBlockLetterDay({
      finished: dayA!,
      context: ctx(),
      letter: "A",
      newId: () => "aware",
      blockPlannedExerciseIds: planned,
    });
    expect(ignored).toBeDefined();
    expect(aware).toBeDefined();

    // Blind rebuild clones the finished working day; avoid-aware must rotate at least one slot.
    expect(strengthIds(ignored!)).toEqual(strengthIds(dayA!));
    expect(strengthIds(aware!).every((id) => planned.has(id))).toBe(false);
  });

  it("replenish passes sibling + finished planned ids into the new day", () => {
    const days = generateBlock({
      kind: "lower",
      context: ctx(),
      newId: () => "repl1",
    });
    const [dayA, dayB, dayC] = days;
    savePlanDays(days);
    const planned = new Set(
      [...strengthIds(dayA!), ...strengthIds(dayB!), ...strengthIds(dayC!)],
    );

    const queue = replenishBlockOnQueue({
      finished: dayA!,
      queue: completeNext({ items: days.map((day) => day.id) }),
      context: ctx(),
      newId: () => "replnew",
    });

    const newA = getPlanDay(queue.items[queue.items.length - 1]!);
    expect(newA?.block?.letter).toBe("A");
    expect(strengthIds(newA!).every((id) => planned.has(id))).toBe(false);
  });
});
