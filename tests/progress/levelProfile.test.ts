import { describe, expect, it } from "vitest";
import { buildLevelProfile, weightedMedianTier } from "../../src/progress/levelProfile";
import type { ProfileVote } from "../../src/progress/profileVotes";
import type { Exercise, ExerciseMemory } from "../../src/domain/types";
import { emptyMemory } from "../../src/session/history";

const NOW = new Date("2026-11-30T12:00:00Z");

const standards = {
  novice: 1,
  beginner: 3,
  intermediate: 8,
  advanced: 12,
  elite: 20,
};

function exercise(id: string, pattern: Exercise["pattern"]): Exercise {
  return {
    id,
    name: id,
    pattern,
    type: "dynamic",
    muscles: [],
    joints: [],
    standards,
  };
}

function trained(id: string, bestReps: number): ExerciseMemory {
  return {
    ...emptyMemory(id),
    bestReps,
    lastSessionAt: NOW.toISOString(),
    sessionsAtStandard: 1,
  };
}

describe("buildLevelProfile", () => {
  it("aggregates per pattern with within-tier percent", () => {
    const graph = {
      row_a: exercise("row_a", "horizontal_pull"),
      row_b: exercise("row_b", "horizontal_pull"),
      pull: exercise("pull", "vertical_pull"),
    };
    const memories: Record<string, ExerciseMemory> = {
      row_a: trained("row_a", 10),
      row_b: trained("row_b", 10),
      pull: trained("pull", 8),
    };
    const model = buildLevelProfile({ graph, memories, now: NOW, index: { byId: new Map(), byFamily: new Map() } });
    expect(model.rows).toHaveLength(2);
    const horizontal = model.rows.find((r) => r.pattern === "horizontal_pull");
    expect(horizontal?.tier).toBe("intermediate");
    expect(horizontal?.withinPercent).toBe(50);
    const vertical = model.rows.find((r) => r.pattern === "vertical_pull");
    expect(vertical?.tier).toBe("intermediate");
    expect(vertical?.withinPercent).toBe(0);
  });

  it("returns no rows without trained standards", () => {
    const model = buildLevelProfile({ graph: {}, memories: {} });
    expect(model.rows).toEqual([]);
  });
});

describe("weightedMedianTier", () => {
  function vote(tier: ProfileVote["tier"], weight: number): ProfileVote {
    return {
      exerciseId: tier,
      pattern: "squat",
      tier,
      withinPercent: 0,
      continuum: 0,
      weight,
    };
  }

  it("favours heavier recent votes over many light old ones", () => {
    expect(
      weightedMedianTier([
        vote("novice", 0.1),
        vote("novice", 0.1),
        vote("beginner", 0.1),
        vote("elite", 1),
      ]),
    ).toBe("elite");
  });
});
