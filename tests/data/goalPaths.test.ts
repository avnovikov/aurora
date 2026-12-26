import { describe, expect, it } from "vitest";
import { AUTO_PICK_EXERCISES, EXERCISE_GRAPH, isPlannable, PLANNABLE_EXERCISES, requireExercise } from "../../src/data/exerciseGraph";
import { GOAL_PATH_ONLY, GOAL_PATHS, goalPathOf, stepsTo } from "../../src/data/goalPaths";
import { placeOnLadder } from "../../src/data/enrich/ladder";
import { SKILL_PROGRESSIONS } from "../../src/data/ntc/skillProgressions";
import { tierIndex } from "../../src/domain/skillTier";

const level = (id: string): number => tierIndex(requireExercise(id).difficulty ?? "beginner");
const requiredBy = (path: (typeof GOAL_PATHS)[number]): string[] => Object.values(path.requires ?? {}).flat();

describe("goal paths (#443)", () => {
  it("name only moves the planner can dose", () => {
    const ids = GOAL_PATHS.flatMap((path) => [...path.goalIds, ...path.rungs, ...path.support, ...requiredBy(path)]);
    const bad = [...new Set(ids)].filter((id) => !EXERCISE_GRAPH[id] || !isPlannable(EXERCISE_GRAPH[id]));
    expect(bad).toEqual([]);
  });

  it("give each goal one path, without repeated steps or steps harder than the goal", () => {
    const goals = GOAL_PATHS.flatMap((path) => path.goalIds);
    expect(new Set(goals).size).toBe(goals.length);
    for (const path of GOAL_PATHS) {
      expect(new Set(path.rungs).size).toBe(path.rungs.length);
      for (const goal of path.goalIds) {
        const steps = stepsTo(path, goal);
        // The library calls Explosive Pull-Up elite too, so levels are only bounded, not ordered.
        expect(steps.filter((id) => level(id) > level(goal)), goal).toEqual([]);
      }
    }
  });

  it("list a requirement only for a step on the path, and never go in circles", () => {
    const visit = (id: string, trail: readonly string[]): void => {
      expect(trail, `${[...trail, id].join(" > ")}`).not.toContain(id);
      for (const next of requiredBy(goalPathOf(id) ?? GOAL_PATHS[0]!)) {
        visit(next, [...trail, id]);
      }
    };
    for (const path of GOAL_PATHS) {
      for (const id of Object.keys(path.requires ?? {})) {
        expect([...path.rungs, ...path.goalIds]).toContain(id);
      }
      path.goalIds.forEach((goal) => visit(goal, []));
    }
  });

  it("say how sure the order is: a path without sources is low confidence", () => {
    for (const path of GOAL_PATHS) {
      expect(path.sources.length > 0 || path.confidence === "low", path.goalIds.join()).toBe(true);
    }
  });

  it("use every new step, each on its own ladder rung", () => {
    const rungs = new Set(GOAL_PATHS.flatMap((path) => path.rungs));
    expect(SKILL_PROGRESSIONS).toHaveLength(29);
    expect(SKILL_PROGRESSIONS.filter(({ id }) => !rungs.has(id))).toEqual([]);
    for (const { rungs: steps } of GOAL_PATHS) {
      const placed = steps.map((id) => ({ id, at: placeOnLadder(requireExercise(id).name) }));
      for (const [index, { id, at }] of placed.entries()) {
        const before = placed.slice(0, index).filter((other) => at && other.at?.family.id === at.family.id);
        // Standard and Diamond push-ups share an ordinary rung.
        if (GOAL_PATH_ONLY.has(id)) {
          expect(before.filter((other) => other.at!.rank >= at!.rank), id).toEqual([]);
        }
      }
    }
  });

  it("keep their special steps out of every automatic pick", () => {
    expect(AUTO_PICK_EXERCISES.filter(({ id }) => GOAL_PATH_ONLY.has(id))).toEqual([]);
    const links = PLANNABLE_EXERCISES.filter(({ id }) => !GOAL_PATHS.some((path) => path.rungs.includes(id) || path.goalIds.includes(id)));
    expect(links.filter(({ easierId, harderId }) => [easierId, harderId].some((id) => id && GOAL_PATH_ONLY.has(id)))).toEqual([]);
  });
});
