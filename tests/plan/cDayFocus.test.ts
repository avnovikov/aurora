import { expect, it } from "vitest";
import { previewQueue } from "../../src/plan/dayPreview";
import type { AthleteState } from "../../src/plan/dayPreview";
import { generateBlock, generateBlockLetterDay } from "../../src/plan/generateBlock";
import { getPlanDay, replaceDaySlotExercise, savePlanDays } from "../../src/plan/planDays";
import { savePlanQueue } from "../../src/plan/queue";
import { rebuildQueuedBlockDays } from "../../src/plan/rebuildQueuedBlockDays";
import { emptyMemory } from "../../src/session/history";
import { loadProfile } from "../../src/settings/profile";
import { planTodaySession } from "../../src/ui/planTodaySession";
import { useMemoryStorage } from "../helpers/storage";

const now = new Date();
const athlete: AthleteState = {
  level: "intermediate",
  equipment: ["body", "bar", "rings"],
  jointHistory: [],
  excluded: [],
  deloadActive: false,
  memories: Object.fromEntries(["reverse_lunge", "step_up"].map((id) => [
    id, { ...emptyMemory(id), loggedTier: "elite", lastSessionAt: now.toISOString() },
  ])),
  history: [{
    id: "recent",
    completedAt: now.toISOString(),
    templateId: "old-lower",
    templateName: "Lower body",
    evaluation: "on_target",
    setCount: 3,
    exerciseIds: ["reverse_lunge"],
  }],
};

useMemoryStorage(() => ({
  "aurora.poc.memory.v2": JSON.stringify(athlete.memories),
  "aurora.poc.history.v1": JSON.stringify(athlete.history),
}));

it("leads with an untrained ladder even at a declared plan level, including on replenishment", () => {
  const [a, , c] = generateBlock({ kind: "lower", context: athlete, newId: () => "lower" });
  expect(c?.slots[0]?.label).toBe("Hamstring");
  expect(generateBlockLetterDay({
    finished: a!, context: athlete, letter: "C", newId: () => "replacement",
  })?.slots[0]?.label).toBe("Hamstring");
});

it("keeps a deliberate goal ahead of training coverage", () => {
  const [, , c] = generateBlock({
    kind: "lower", target: "pistol_squat", context: athlete, newId: () => "goal",
  });
  expect(c?.slots[0]?.label).toBe("Toward Pistol squat");
});

it("starts C from Today with the moves the plan shows", () => {
  const [a, b, c] = generateBlock({ kind: "lower", context: athlete, newId: () => "lower" });
  const queue = [c!, a!, b!];
  savePlanDays(queue);
  savePlanQueue({ items: queue.map((day) => day.id) });
  const started = planTodaySession({ sleepQuality: "good", painJoints: [] }, { light: false }, {
    ...loadProfile(), equipment: [...athlete.equipment],
  });
  expect(started.work.map((row) => row.exerciseId)).toEqual(
    previewQueue(queue, athlete)[0]?.map((row) => row.exerciseId),
  );
});

it("moves up on an explicit goal after two sessions at the cap", () => {
  const last = { reps: [30, 30, 30], before: [30, 30, 30], metPlan: true, at: now.toISOString() };
  const ready = { ...athlete, memories: { ...athlete.memories, step_up: { ...athlete.memories.step_up!, last } } };
  const days = generateBlock({ kind: "lower", target: "pistol_squat", context: ready, newId: () => "goal" });
  const [, , c] = previewQueue(days, ready);
  expect(c?.[0]?.exerciseId).toBe("bulgarian_split");
});

it("rebuilds interleaved days in place without promoting defaults to explicit goals", () => {
  const [fullA, , fullC] = generateBlock({ kind: "full", context: athlete, newId: () => "full" });
  const [lowerA, , lowerC] = generateBlock({ kind: "lower", context: athlete, newId: () => "lower" });
  const [skill] = generateBlock({ kind: "skill", target: "pistol_squat", context: athlete, newId: () => "skill" });
  const legacyLowerC = { ...lowerC!, block: { ...lowerC!.block!, targetExerciseId: undefined } };
  const nonBlock = { ...fullA!, id: "care", block: undefined };
  const order = [fullA!, lowerA!, fullC!, nonBlock, legacyLowerC, skill!];
  const rebuilt = rebuildQueuedBlockDays(order, athlete);
  expect(rebuilt.map((day) => day.id)).toEqual(order.map((day) => day.id));
  expect(rebuilt[2]?.targetExerciseIds).toEqual(fullC?.targetExerciseIds);
  expect(rebuilt[2]?.block?.targetExerciseId).toBeUndefined();
  expect(rebuilt[3]).toBe(nonBlock);
  expect(rebuilt[4]?.slots[0]?.label).toBe("Hamstring");
  expect(rebuilt[5]?.block?.targetExerciseId).toBe("pistol_squat");
});

it("keeps a legacy explicit goal even if no lead slot could be used", () => {
  const [day] = generateBlock({
    kind: "lower", target: "pullup", context: { ...athlete, equipment: ["body"] },
  });
  const legacy = { ...day!, block: { ...day!.block!, targetExerciseId: undefined } };
  expect(legacy.slots.some((slot) => slot.id.endsWith("_lead"))).toBe(false);
  expect(rebuildQueuedBlockDays([legacy], athlete)[0]?.block?.targetExerciseId).toBe("pullup");
});

it("preserves a saved swap through a rebuild", () => {
  const [day] = generateBlock({ kind: "lower", context: athlete });
  const slot = day!.slots[0]!;
  savePlanDays([day!]);
  replaceDaySlotExercise(day!.id, slot.id, "pistol_squat");
  const changed = getPlanDay(day!.id)!;
  expect(rebuildQueuedBlockDays([changed], athlete)[0]?.slots.find((row) => row.id === slot.id))
    .toMatchObject({ exerciseId: "pistol_squat", dose: slot.dose });
  expect(rebuildQueuedBlockDays([changed], athlete, "reset")[0]?.slots.find((row) => row.id === slot.id))
    .toMatchObject({ exerciseId: "pistol_squat" });
});

it("retains ambiguous legacy slots when rebuilding", () => {
  const [day] = generateBlock({ kind: "lower", context: athlete });
  const slots = day!.slots.map((slot, index) => {
    const { id, label, pattern, dose, restSeconds, pinned } = slot;
    return { id, label, pattern, dose, restSeconds, pinned, exerciseId: index === 0 ? "pistol_squat" : slot.exerciseId };
  });
  const legacy = { ...day!, slots };
  expect(rebuildQueuedBlockDays([legacy], athlete)[0]?.slots[0]?.exerciseId).toBe("pistol_squat");
  expect(rebuildQueuedBlockDays([legacy], athlete, "reset")[0]?.slots[0]?.exerciseId).toBe(day!.slots[0]?.exerciseId);
});
