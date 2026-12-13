import { describe, expect, it } from "vitest";
import type { Exercise, ExerciseMemory } from "../../src/domain/types";
import { buildLevelProfile } from "../../src/progress/levelProfile";
import { tierProgressFromContinuum } from "../../src/progress/withinTierProgress";
import { emptyMemory } from "../../src/session/history";

const NOW = new Date("2026-11-30T12:00:00Z");
const EMPTY_INDEX = { byId: new Map(), byFamily: new Map() };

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

function profileOf(
  graph: Record<string, Exercise>,
  memories: Record<string, ExerciseMemory>,
) {
  return buildLevelProfile({ graph, memories, now: NOW, index: EMPTY_INDEX });
}

describe("buildLevelProfile", () => {
  it("aggregates per pattern with within-tier percent", () => {
    const model = profileOf(
      {
        row_a: exercise("row_a", "horizontal_pull"),
        row_b: exercise("row_b", "horizontal_pull"),
        pull: exercise("pull", "vertical_pull"),
      },
      {
        row_a: trained("row_a", 10),
        row_b: trained("row_b", 10),
        pull: trained("pull", 8),
      },
    );
    expect(model.rows).toHaveLength(2);
    const horizontal = model.rows.find((r) => r.pattern === "horizontal_pull");
    expect(horizontal?.tier).toBe("intermediate");
    expect(horizontal?.withinPercent).toBe(50);
    const vertical = model.rows.find((r) => r.pattern === "vertical_pull");
    expect(vertical?.tier).toBe("intermediate");
    expect(vertical?.withinPercent).toBe(0);
  });

  it("returns no rows without trained standards", () => {
    expect(buildLevelProfile({ graph: {}, memories: {} }).rows).toEqual([]);
  });

  it("does not tank continuum when one soft tip joins a strong tip", () => {
    // Equal Body weight: median-of-tiers would snap to Novice (half-split → lower).
    // Weighted mean continuum should stay mid-ladder (~38%), not ~0.
    const model = profileOf(
      {
        strong: exercise("strong", "horizontal_push"),
        soft: exercise("soft", "horizontal_push"),
      },
      {
        strong: trained("strong", 12), // Advanced 0% → continuum 75
        soft: trained("soft", 1), // Novice → continuum ~0
      },
    );
    const push = model.rows.find((r) => r.pattern === "horizontal_push");
    expect(push?.continuumPercent).toBe(38);
    expect(push?.tier).toBe("beginner");
    expect(push?.withinPercent).toBeGreaterThan(0);
  });

  it("blends several soft tips with one elite tip instead of snapping to novice", () => {
    const model = profileOf(
      {
        elite_tip: exercise("elite_tip", "squat"),
        soft_a: exercise("soft_a", "squat"),
        soft_b: exercise("soft_b", "squat"),
        soft_c: exercise("soft_c", "squat"),
      },
      {
        elite_tip: trained("elite_tip", 20),
        soft_a: trained("soft_a", 1),
        soft_b: trained("soft_b", 1),
        soft_c: trained("soft_c", 1),
      },
    );
    const squat = model.rows.find((r) => r.pattern === "squat");
    // continuum: (1 + 0 + 0 + 0) / 4 = 0.25 → 25%, beginner band — not novice 0
    expect(squat?.continuumPercent).toBe(25);
    expect(squat?.tier).toBe("beginner");
  });
});

describe("tierProgressFromContinuum", () => {
  it("maps averaged continuum back onto a tier band", () => {
    expect(tierProgressFromContinuum(0.375)).toEqual({
      tier: "beginner",
      withinPercent: 50,
    });
    expect(tierProgressFromContinuum(1)).toEqual({
      tier: "elite",
      withinPercent: 100,
    });
  });
});
