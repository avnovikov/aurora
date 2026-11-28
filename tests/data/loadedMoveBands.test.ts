import { describe, expect, it } from "vitest";
import { EXERCISE_GRAPH, isPlannable } from "../../src/data/exerciseGraph";
import { patternFromName } from "../../src/data/enrich/patternByName";

describe("loaded-move rep bands (#300)", () => {
  it("classifies kettlebell swings as hinge work, not mobility warm-ups", () => {
    expect(patternFromName("Kettlebell Swings")).toBe("hinge");
    expect(patternFromName("2 Handed Kettlebell Swing")).toBe("hinge");
    for (const id of ["wger_331", "wger_9"] as const) {
      const move = EXERCISE_GRAPH[id]!;
      expect(move.pattern, id).toBe("hinge");
      expect(move.role, id).toBe("work");
      expect(move.effort, id).toBe("reps");
      expect(move.standards, id).toEqual({
        novice: 5,
        beginner: 10,
        intermediate: 20,
        advanced: 30,
        elite: 50,
      });
      expect(isPlannable(move), id).toBe(true);
    }
  });

  it("keeps externally loaded rows out of the bodyweight row family", () => {
    for (const id of ["fedb_one_arm_kettlebell_row", "fedb_two_arm_kettlebell_row", "wger_490"] as const) {
      const move = EXERCISE_GRAPH[id]!;
      expect(move.standardsSource?.kind, id).not.toBe("family");
      expect(move.standardsSource?.kind, id).not.toBe("none");
      expect(move.standards, id).toBeDefined();
    }
  });

  it("re-researched alternating kettlebell press is not derived from a bodyweight parent", () => {
    const press = EXERCISE_GRAPH.fedb_alternating_kettlebell_press!;
    expect(press.standardsSource?.kind).toBe("sourced");
    expect(press.standardsSource?.label).toMatch(/StrongFirst/);
    expect(press.standards).toEqual({
      novice: 2,
      beginner: 5,
      intermediate: 8,
      advanced: 12,
      elite: 15,
    });
  });
});
