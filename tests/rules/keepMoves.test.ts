import { describe, expect, it } from "vitest";
import { EXERCISE_GRAPH } from "../../src/data/exerciseGraph";
import { SESSION_TEMPLATES, templateToStarter } from "../../src/data/seed";
import type { ExerciseMemory, LastSession } from "../../src/domain/types";
import { previewQueue, type AthleteState } from "../../src/plan/dayPreview";
import { emptyMemory } from "../../src/progress/levelEvidence";
import { doseCap } from "../../src/rules/doseCaps";
import { planSession } from "../../src/rules/planSession";
import { useMemoryStorage } from "../helpers/storage";

useMemoryStorage(() => ({}));

const DAY_MS = 86_400_000;
const daysAgo = (days: number): string => new Date(Date.now() - days * DAY_MS).toISOString();
const readiness = { painJoints: [], sleepQuality: "good" } as const;
const legs = SESSION_TEMPLATES.find(({ id }) => id === "tmpl_legs")!;

function memory(exerciseId: string, over: Partial<ExerciseMemory>): ExerciseMemory {
  return { ...emptyMemory(exerciseId), ...over };
}

/** One slot, so nothing but the rule under test can move it. */
function planOne(exerciseId: string, memories: Record<string, ExerciseMemory>) {
  const program = templateToStarter(legs);
  const slot = { ...program.slots[0]!, id: "only", exerciseId, allowConsecutiveRepeat: false, pinned: false };
  return planSession(readiness, { ...program, slots: [slot] }, memories).work[0]!;
}

describe("a planned move stays from session to session (#464)", () => {
  const stored = legs.slots.map(({ exerciseId }) => exerciseId);
  const trained = Object.fromEntries(stored.map((id) => [
    id, memory(id, { bestReps: 6, loggedTier: "beginner", last: { reps: [6, 6, 6], metPlan: true, at: daysAgo(3) } }),
  ]));
  const athlete: AthleteState = {
    memories: trained,
    history: [{
      id: "1", completedAt: daysAgo(3), templateId: legs.id, templateName: legs.name,
      evaluation: "on_target", setCount: 5, exerciseIds: stored,
    }],
    jointHistory: [],
    equipment: ["body", "bar", "rings", "dumbbell", "kettlebell", "band", "bench"] as AthleteState["equipment"],
    excluded: [],
    deloadActive: false,
  };

  it("on two days of the same kind in a row, even when every move is already trained", () => {
    for (const day of previewQueue([legs, legs], athlete)) {
      expect(day.map(({ exerciseId }) => exerciseId)).toEqual(stored);
    }
  });

  it("on the C day of a block that shares a move with its A day", () => {
    const day = (letter: "A" | "C") => ({
      ...legs, id: `day_${letter}`, block: { id: "block", letter },
    }) as typeof legs;
    const [, c] = previewQueue([day("A"), day("C")], athlete);
    expect(c!.map(({ exerciseId }) => exerciseId)).toEqual(stored);
  });
});

describe("a new harder move needs two recent sessions at the cap (#464)", () => {
  const easier = "bodyweight_squat";
  const harderId = EXERCISE_GRAPH[easier]!.harderId!;
  const elite = { bestReps: 60, loggedTier: "elite", sessionsAtStandard: 4 } as const;
  const cap = doseCap(EXERCISE_GRAPH[easier]!, "elite");
  const atCap = (days: number): LastSession => ({ reps: [cap, cap, cap], before: [cap, cap, cap], metPlan: true, at: daysAgo(days) });

  it("so an old result alone does not unlock it", () => {
    expect(planOne(easier, { [easier]: memory(easier, { ...elite, last: atCap(43) }) }).exerciseId).toBe(easier);
  });

  it("nor does a best without a recorded session", () => {
    expect(planOne(easier, { [easier]: memory(easier, elite) }).exerciseId).toBe(easier);
  });

  it("and two recent ones do", () => {
    expect(planOne(easier, { [easier]: memory(easier, { ...elite, last: atCap(3) }) }).exerciseId).toBe(harderId);
  });

  it("while a harder move already trained stays", () => {
    const memories = {
      [easier]: memory(easier, { ...elite, last: atCap(43) }),
      [harderId]: memory(harderId, { bestReps: 5, loggedTier: "beginner" }),
    };
    expect(planOne(easier, memories).exerciseId).toBe(harderId);
  });

  it("and a level set by hand still says where to start", () => {
    expect(planOne(easier, { [easier]: memory(easier, { declaredTier: "advanced" }) }).exerciseId).toBe(harderId);
  });
});
