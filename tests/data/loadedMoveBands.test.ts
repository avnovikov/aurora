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

  it("Dumbbell Calf Raise takes the Endura BW calf raise band", () => {
    const db = EXERCISE_GRAPH.wger_2661!;
    const bw = EXERCISE_GRAPH.calf_raise!;
    expect(db.standardsSource).toEqual({
      kind: "endura",
      label: "Endura BW calf raise men 20–29",
    });
    expect(db.standards).toEqual(bw.standards);
    expect(db.effort).toBe("reps");
    expect(isPlannable(db)).toBe(true);
  });

  it("3-MBT + cadence coaching; power plyo stays tierless; ski hops / star jump banded", () => {
    expect(EXERCISE_GRAPH.ntc_squat_thrust!.standardsSource?.kind).toBe("sourced");
    expect(EXERCISE_GRAPH.ntc_jumping_jacks!.standards).toEqual({
      novice: 20,
      beginner: 30,
      intermediate: 45,
      advanced: 60,
      elite: 90,
    });
    expect(EXERCISE_GRAPH.ntc_ski_hops!.standards).toEqual({
      novice: 10,
      beginner: 20,
      intermediate: 30,
      advanced: 45,
      elite: 60,
    });
    expect(EXERCISE_GRAPH.hf_150!.standards).toEqual({
      novice: 20,
      beginner: 30,
      intermediate: 45,
      advanced: 60,
      elite: 90,
    });
    // Power / distance / landing drills stay not_max_test.
    expect(EXERCISE_GRAPH.hf_141!.standards).toBeUndefined();
    expect(EXERCISE_GRAPH.hf_141!.standardsSource?.kind).toBe("none");
    expect(EXERCISE_GRAPH.fedb_standing_long_jump!.standards).toBeUndefined();
    expect(EXERCISE_GRAPH.fedb_bench_jump!.standards).toBeUndefined();
  });
});
