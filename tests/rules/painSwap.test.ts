import { describe, expect, it } from "vitest";
import { requireExercise } from "../../src/data/exerciseGraph";
import { SESSION_TEMPLATES, templateToStarter } from "../../src/data/seed";
import type { SessionTemplate } from "../../src/domain/program";
import type { Exercise, ExerciseMemory } from "../../src/domain/types";
import { AREA_KINDS } from "../../src/plan/dayKinds";
import { generateBlock, type BlockKind } from "../../src/plan/generateBlock";
import { planSession } from "../../src/rules/planSession";
import { resolveSlot } from "../../src/rules/resolveSlot";
import { emptyMemory } from "../../src/session/history";
import { JOINT_IDS } from "../../src/settings/jointHistory";

const move = (id: string, over: Partial<Exercise> = {}): Exercise => ({
  ...requireExercise("bodyweight_squat"),
  easierId: undefined,
  harderId: undefined,
  standards: undefined,
  id,
  name: id,
  ...over,
});

function resolve(exercise: Exercise, others: Exercise[], over: Partial<Parameters<typeof resolveSlot>[0]> = {}) {
  return resolveSlot({
    exercise,
    memory: emptyMemory(exercise.id),
    readiness: { painJoints: ["knee"] },
    dose: { sets: 4, reps: 8, targetRir: 2, addedLoadKg: 0 },
    pinned: false,
    weakLinks: [],
    graph: Object.fromEntries([exercise, ...others].map((item) => [item.id, item])),
    ...over,
  });
}

describe("pain swap (#446)", () => {
  const squat = move("squat", { joints: ["knee"], difficulty: "intermediate" });

  it.each([
    ["has no joint data", { joints: [] }],
    ["loads the sore joint", { joints: ["hip", "knee"] }],
    ["is elite", { joints: ["hip"], difficulty: "elite" as const }],
    ["is harder", { joints: ["hip"], difficulty: "advanced" as const }],
    ["trains something else", { joints: ["hip"], muscles: [{ group: "biceps" as const, role: "primary" as const }] }],
  ])("leaves the move out when the only other move %s", (_, over) => {
    const result = resolve(squat, [move("other", over)]);
    expect(result).toMatchObject({ exerciseId: "squat", leftOut: true, ruleIds: ["pain"] });
  });

  it("does not repeat a move already given today", () => {
    const hinge = move("hinge", { joints: ["hip"] });
    expect(resolve(squat, [hinge]).exerciseId).toBe("hinge");
    expect(resolve(squat, [hinge], { usedToday: new Set(["hinge"]) }).leftOut).toBe(true);
  });

  it("does not leave out an elite move that spares the sore joint", () => {
    const elite = move("elite", { joints: ["hip"], difficulty: "elite" });
    expect(resolve(elite, [])).toMatchObject({ exerciseId: "elite" });
    expect(resolve(elite, []).leftOut).toBeUndefined();
  });

  it("never advances or steps back into a move that loads the sore joint", () => {
    const start = move("start", { joints: ["hip"], harderId: "next", easierId: "back" });
    const next = move("next", { joints: ["knee"] });
    const back = move("back", { joints: [] });
    const ready = { ...emptyMemory("start"), sessionsAtStandard: 2 };
    const stalled = { ...emptyMemory("start"), sessionsBelowFloor: 2 };
    expect(resolve(start, [next, back], { memory: ready }).exerciseId).toBe("start");
    expect(resolve(start, [next, back], { memory: stalled }).exerciseId).toBe("start");
  });

  it("keeps the light-day cut on the swapped move", () => {
    const result = resolve(squat, [move("hinge", { joints: ["hip"] })], {
      readiness: { painJoints: ["knee"], sleepQuality: "poor" },
    });
    expect(result.ruleIds).toEqual(["pain", "light_day"]);
    expect(result.dose.sets).toBe(2);
  });
});

const targets = [...new Set(SESSION_TEMPLATES.flatMap((day) => day.targetExerciseIds ?? [])), "hf_34", "hf_58", "hf_112"];
const kinds: [BlockKind, string | undefined][] = [
  ...AREA_KINDS.map((kind): [BlockKind, undefined] => [kind, undefined]),
  ...targets.map((target): [BlockKind, string] => ["skill", target]),
];

function generatedDays(): SessionTemplate[] {
  let id = 0;
  return kinds.flatMap(([kind, target]) =>
    generateBlock({
      kind,
      target,
      context: { memories: {}, jointHistory: [], excluded: [], level: "advanced" },
      newId: () => `gen${++id}`,
    }),
  );
}

const DAYS = [...SESSION_TEMPLATES, ...generatedDays()];

type Memories = Record<string, ExerciseMemory>;
const memoriesFor = (day: SessionTemplate, over: Partial<ExerciseMemory>): Memories =>
  Object.fromEntries(day.slots.map(({ exerciseId }) => [exerciseId, { ...emptyMemory(exerciseId), ...over }]));

const ATHLETES: [string, (day: SessionTemplate) => Memories][] = [
  ["new", () => ({})],
  ["ready to advance", (day) => memoriesFor(day, { sessionsAtStandard: 3, bestReps: 30 })],
  ["stalled", (day) => memoriesFor(day, { sessionsBelowFloor: 3, bestReps: 2 })],
];

describe.each(JOINT_IDS)("a sore %s on every built-in and generated day (#446)", (joint) => {
  it.each(ATHLETES)("never trains it, and accounts for every slot: %s athlete", (_, memories) => {
    for (const day of DAYS) {
      const planned = planSession({ painJoints: [joint] }, templateToStarter(day), memories(day), { focus: day.focus });
      planned.work.forEach((item, index) => {
        const { joints, difficulty } = requireExercise(item.exerciseId);
        expect(joints, `${day.name}: ${item.exerciseName}`).not.toContain(joint);
        expect(joints.length, `${day.name}: ${item.exerciseName}`).toBeGreaterThan(0);
        if (item.ruleIds.includes("pain")) {
          expect(difficulty, `${day.name}: ${item.exerciseName}`).not.toBe("elite");
          expect(planned.work.slice(0, index).map(({ exerciseId }) => exerciseId)).not.toContain(item.exerciseId);
        }
      });
      const leftOut = planned.leftOut ?? [];
      expect(leftOut.every((item) => item.joints.includes(joint))).toBe(true);
      expect([...planned.work, ...leftOut].map(({ slotId }) => slotId).sort()).toEqual(day.slots.map(({ id }) => id).sort());
    }
  });
});
