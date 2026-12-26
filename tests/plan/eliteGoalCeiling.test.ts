import { describe, expect, it } from "vitest";
import { EXERCISE_GRAPH, PLANNABLE_EXERCISES } from "../../src/data/exerciseGraph";
import { SKILL_TIERS, tierIndex } from "../../src/domain/skillTier";
import type { SkillTier } from "../../src/domain/types";
import { previewQueue, type AthleteState } from "../../src/plan/dayPreview";
import { generateBlock } from "../../src/plan/generateBlock";
import { EQUIPMENT_IDS } from "../../src/domain/program";
import { emptyMemory } from "../../src/progress/levelEvidence";
import { useMemoryStorage } from "../helpers/storage";

useMemoryStorage(() => ({}));

const LEVELS = SKILL_TIERS.filter((tier) => tier !== "novice");
const ELITE_GOALS = PLANNABLE_EXERCISES.filter((exercise) => exercise.difficulty === "elite");

const athleteAt = (level: SkillTier): AthleteState => ({
  memories: {},
  history: [],
  jointHistory: [],
  equipment: [...EQUIPMENT_IDS],
  excluded: [],
  deloadActive: false,
  level,
});

const difficulty = (id: string): number => tierIndex(EXERCISE_GRAPH[id]?.difficulty ?? "beginner");

/** The main move of days A, B and C as the session would really prescribe it. */
function mainMoves(target: string, level: SkillTier): string[] {
  const athlete = athleteAt(level);
  const days = generateBlock({ kind: "skill", target, context: athlete, newId: () => "goal" });
  return previewQueue(days, athlete).map((rows) => rows[0]!.exerciseId);
}

describe("elite goals never outrun the working move (#443)", () => {
  it.each(LEVELS)("at plan level %s, days B and C are never harder than day A", (level) => {
    const tooHard = ELITE_GOALS.flatMap(({ id, name }) => {
      const [a, b, c] = mainMoves(id, level) as [string, string, string];
      return Math.max(difficulty(b), difficulty(c)) > difficulty(a) ? [`${name}: ${a} / ${b} / ${c}`] : [];
    });
    expect(tooHard).toEqual([]);
  });

  it("gives a beginner aiming at Full Planche only planche leans", () => {
    expect(mainMoves("hf_34", "beginner")).toEqual(["hf_31", "hf_31", "hf_31"]);
  });

  it("does not turn an unlogged Tuck Planche into a harder planche at plan level advanced", () => {
    const moves = mainMoves("hf_34", "advanced");
    expect(moves[0]).toBe("hf_32");
    expect(moves).not.toContain("hf_33");
    expect(moves).not.toContain("hf_34");
  });

  it("keeps ordinary area days at or below the working move too", () => {
    const athlete = athleteAt("beginner");
    const [a, b, c] = generateBlock({ kind: "upper", context: athlete, newId: () => "area" });
    const overhead = [a, b, c].map((day) => day!.slots.find((slot) => slot.label === "Overhead push")!.exerciseId);
    expect(overhead.map(difficulty)).toEqual([0, 0, 0].map(() => difficulty(overhead[0]!)));
  });

  it("labels the main slot as working toward the goal until it is the goal", () => {
    const label = (level: SkillTier): string | undefined =>
      generateBlock({ kind: "skill", target: "hf_34", context: athleteAt(level) })[0]?.slots[0]?.label;
    expect(label("beginner")).toBe("Toward Full Planche");
    expect(label("elite")).toBe("Full Planche");
  });

  it("drops \"Toward\" when logged results move the session on to the goal itself", () => {
    const athlete = athleteAt("beginner");
    const days = generateBlock({ kind: "skill", target: "hf_33", context: athlete, newId: () => "goal" });
    const tuck = { ...days[0]!, slots: [{ ...days[0]!.slots[0]!, exerciseId: "hf_32" }] };
    const memories = { hf_32: { ...emptyMemory("hf_32"), loggedTier: "advanced" as const } };
    expect(previewQueue([tuck], { ...athlete, memories })[0]?.[0]).toMatchObject({
      exerciseId: "hf_33",
      label: "Straddle planche",
    });
  });
});

describe("skill links do not skip a step (#443)", () => {
  it.each([
    ["Tuck Planche", "Straddle Planche"],
    ["Straddle Planche", "Full Planche"],
    ["Tuck Front Lever", "Full Front Lever"],
    ["Full Front Lever", "Front Lever Row"],
    ["Archer Pull-Up", "One-Arm Pull-Up"],
    ["Archer Push-Up", "One-Arm Push-Up"],
  ])("%s leads to %s and back", (easier, harder) => {
    const byName = new Map(PLANNABLE_EXERCISES.map((exercise) => [exercise.name, exercise]));
    expect(byName.get(easier)?.harderId).toBe(byName.get(harder)?.id);
    expect(byName.get(harder)?.easierId).toBe(byName.get(easier)?.id);
  });
});
