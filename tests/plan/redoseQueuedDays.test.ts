import { describe, expect, it } from "vitest";
import type { SessionTemplate } from "../../src/domain/program";
import type { Exercise, ExerciseMemory } from "../../src/domain/types";
import { redoseQueuedDays } from "../../src/plan/redoseQueuedDays";

function exercise(
  partial: Partial<Exercise> & Pick<Exercise, "id" | "name" | "standards">,
): Exercise {
  return {
    pattern: "squat",
    type: "dynamic",
    muscles: [{ group: "quadriceps", role: "primary" }],
    joints: ["knee"],
    ...partial,
  };
}

function memory(
  partial: Partial<ExerciseMemory> & Pick<ExerciseMemory, "exerciseId">,
): ExerciseMemory {
  return {
    sessionsAtStandard: 0,
    sessionsBelowFloor: 0,
    lastAddedLoadKg: 0,
    weakLinkSessionsRemaining: 0,
    ...partial,
  };
}

function day(partial: Partial<SessionTemplate> & Pick<SessionTemplate, "id" | "slots">): SessionTemplate {
  return {
    name: partial.name ?? partial.id,
    focus: "strength",
    targetExerciseIds: [],
    warmupByLevel: { beginner: [], intermediate: [], advanced: [] },
    cooldownStationIds: [],
    repeat: false,
    ...partial,
  };
}

const reverseLunge = exercise({
  id: "reverse_lunge",
  name: "Reverse lunge",
  standards: { novice: 4, beginner: 6, intermediate: 15, advanced: 28, elite: 45 },
});

const stepUp = exercise({
  id: "step_up",
  name: "Step-up",
  standards: { novice: 6, beginner: 10, intermediate: 15, advanced: 20, elite: 25 },
});

const graph = {
  [reverseLunge.id]: reverseLunge,
  [stepUp.id]: stepUp,
};

describe("redoseQueuedDays (#367)", () => {
  it("raises planned reps when logged tier / PB demands more (provenBestFloor)", () => {
    const queued = day({
      id: "day_later",
      name: "Full body · C",
      slots: [
        {
          id: "s1",
          label: "Lunge",
          exerciseId: "reverse_lunge",
          pattern: "squat",
          dose: { sets: 3, reps: 7, targetRir: 3, addedLoadKg: 0 },
          restSeconds: 90,
          pinned: false,
        },
      ],
    });
    const result = redoseQueuedDays({
      queueItems: ["day_later"],
      daysById: { day_later: queued },
      memories: {
        reverse_lunge: memory({
          exerciseId: "reverse_lunge",
          bestReps: 25,
          loggedTier: "elite",
        }),
      },
      graph,
    });
    expect(result.changes).toHaveLength(1);
    expect(result.days[0]!.slots[0]!.dose.reps).toBeGreaterThan(7);
    // elite cap 20 with proven floor still capped
    expect(result.days[0]!.slots[0]!.dose.reps).toBe(20);
  });

  it("never lowers planned reps", () => {
    const queued = day({
      id: "day_hard",
      slots: [
        {
          id: "s1",
          label: "Step",
          exerciseId: "step_up",
          pattern: "squat",
          dose: { sets: 3, reps: 20, targetRir: 2, addedLoadKg: 0 },
          restSeconds: 90,
          pinned: false,
        },
      ],
    });
    const result = redoseQueuedDays({
      queueItems: ["day_hard"],
      daysById: { day_hard: queued },
      memories: {
        step_up: memory({
          exerciseId: "step_up",
          bestReps: 8,
          loggedTier: "beginner",
        }),
      },
      graph,
    });
    expect(result.changes).toHaveLength(0);
    expect(result.days).toHaveLength(0);
  });

  it("skips pinned slots and moves without standards", () => {
    const tierless = exercise({
      id: "drill",
      name: "Drill",
      standards: undefined as unknown as Exercise["standards"],
    });
    delete (tierless as { standards?: unknown }).standards;
    const queued = day({
      id: "day_mix",
      slots: [
        {
          id: "pin",
          label: "Pinned",
          exerciseId: "reverse_lunge",
          pattern: "squat",
          dose: { sets: 3, reps: 5, targetRir: 3, addedLoadKg: 0 },
          restSeconds: 60,
          pinned: true,
        },
        {
          id: "none",
          label: "Drill",
          exerciseId: "drill",
          pattern: "mobility",
          dose: { sets: 2, reps: 10, targetRir: 2, addedLoadKg: 0 },
          restSeconds: 30,
          pinned: false,
        },
      ],
    });
    const result = redoseQueuedDays({
      queueItems: ["day_mix"],
      daysById: { day_mix: queued },
      memories: {
        reverse_lunge: memory({
          exerciseId: "reverse_lunge",
          bestReps: 25,
          loggedTier: "elite",
        }),
      },
      graph: { ...graph, drill: tierless },
    });
    expect(result.changes).toHaveLength(0);
  });

  it("leaves queue items with no stored generated day untouched", () => {
    const result = redoseQueuedDays({
      queueItems: ["seed_upper_a"],
      daysById: {},
      memories: {},
      graph,
    });
    expect(result.days).toHaveLength(0);
    expect(result.changes).toHaveLength(0);
  });
});
