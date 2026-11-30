import { describe, expect, it } from "vitest";
import type { ExerciseMemory } from "../../src/domain/types";
import { emptyMemory } from "../../src/progress/levelEvidence";
import { syncCousinLoggedTiers } from "../../src/progress/cousinTierSync";

const NOW = new Date("2026-11-30T12:00:00Z");

/** Minimal unweighted → weighted map for pure unit tests. */
const GRAPH = {
  step_up: { weightedId: "wger_722" },
  wger_722: {},
  glute_bridge: { weightedId: "wger_hip" },
  hf_87: { weightedId: "wger_hip" },
  wger_hip: {},
  lone: {},
} as const;

function mem(
  id: string,
  patch: Partial<ExerciseMemory> = {},
): ExerciseMemory {
  return { ...emptyMemory(id), ...patch };
}

describe("syncCousinLoggedTiers", () => {
  it("raises unweighted loggedTier to match a higher weighted cousin", () => {
    const memories = {
      wger_722: mem("wger_722", { loggedTier: "elite", bestReps: 30 }),
      step_up: mem("step_up", { loggedTier: "beginner" }),
    };
    const next = syncCousinLoggedTiers(memories, { seedId: "wger_722", graph: GRAPH, now: NOW });
    expect(next.step_up?.loggedTier).toBe("elite");
    expect(next.step_up?.skillTier).toBe("elite");
    expect(next.step_up?.bestReps).toBeUndefined();
    expect(next.wger_722?.loggedTier).toBe("elite");
  });

  it("raises every unweighted parent of a many-to-one weighted twin", () => {
    const memories = {
      wger_hip: mem("wger_hip", { loggedTier: "advanced" }),
      glute_bridge: mem("glute_bridge"),
      hf_87: mem("hf_87", { loggedTier: "beginner" }),
    };
    const next = syncCousinLoggedTiers(memories, { seedId: "wger_hip", graph: GRAPH, now: NOW });
    expect(next.glute_bridge?.loggedTier).toBe("advanced");
    expect(next.hf_87?.loggedTier).toBe("advanced");
  });

  it("never lowers a higher loggedTier on a cousin", () => {
    const memories = {
      wger_722: mem("wger_722", { loggedTier: "intermediate" }),
      step_up: mem("step_up", { loggedTier: "elite" }),
    };
    const next = syncCousinLoggedTiers(memories, { seedId: "step_up", graph: GRAPH, now: NOW });
    expect(next.step_up?.loggedTier).toBe("elite");
    expect(next.wger_722?.loggedTier).toBe("elite");
  });

  it("is a no-op when the seed has no cousins", () => {
    const memories = { lone: mem("lone", { loggedTier: "advanced" }) };
    const next = syncCousinLoggedTiers(memories, { seedId: "lone", graph: GRAPH, now: NOW });
    expect(next).toEqual(memories);
  });

  it("without seedId, backfills every cluster present in memories", () => {
    const memories = {
      wger_722: mem("wger_722", { loggedTier: "elite", bestReps: 30 }),
      step_up: mem("step_up"),
      wger_hip: mem("wger_hip", { loggedTier: "advanced" }),
      glute_bridge: mem("glute_bridge", { loggedTier: "novice" }),
    };
    const next = syncCousinLoggedTiers(memories, { graph: GRAPH, now: NOW });
    expect(next.step_up?.loggedTier).toBe("elite");
    expect(next.glute_bridge?.loggedTier).toBe("advanced");
  });
});
