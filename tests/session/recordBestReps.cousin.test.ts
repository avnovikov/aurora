import { describe, expect, it } from "vitest";
import { EXERCISE_GRAPH } from "../../src/data/exerciseGraph";
import { emptyMemory, recordBestReps } from "../../src/session/history";

const NOW = new Date("2026-11-30T12:00:00Z");

describe("recordBestReps cousin tier sync (#327)", () => {
  it("raises Step-up loggedTier when Weighted Step-ups hit elite", () => {
    const twinId = EXERCISE_GRAPH.step_up!.weightedId!;
    expect(twinId).toBe("wger_722");
    const start = {
      step_up: { ...emptyMemory("step_up"), loggedTier: "beginner" as const },
    };
    const next = recordBestReps(start, twinId, 30, EXERCISE_GRAPH[twinId], NOW);
    expect(next[twinId]?.loggedTier).toBe("elite");
    expect(next.step_up?.loggedTier).toBe("elite");
    expect(next.step_up?.bestReps).toBeUndefined();
  });

  it("raises both glute unweighted parents from Dumbbell Hip Thrust", () => {
    const twinId = EXERCISE_GRAPH.hf_87!.weightedId!;
    expect(EXERCISE_GRAPH.glute_bridge?.weightedId).toBe(twinId);
    const start = {
      hf_87: { ...emptyMemory("hf_87"), loggedTier: "beginner" as const },
    };
    const next = recordBestReps(start, twinId, 40, EXERCISE_GRAPH[twinId], NOW);
    expect(next.hf_87?.loggedTier).toBeDefined();
    expect(next.glute_bridge?.loggedTier).toBe(next[twinId]?.loggedTier);
    expect(next.hf_87?.loggedTier).toBe(next[twinId]?.loggedTier);
  });
});
