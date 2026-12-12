import { describe, expect, it } from "vitest";
import { detailHtml } from "../../src/library/libraryDetail";
import type { SeedExercise } from "../../src/data/seed";
import type { ExerciseLoggedSession } from "../../src/progress/exerciseLoggedSessions";

const exercise = {
  id: "hf_71",
  name: "Pistol squat",
  pattern: "squat",
  type: "dynamic",
  muscles: [],
  joints: [],
} as SeedExercise;

const legacySession: ExerciseLoggedSession = {
  sessionId: "h1",
  when: "2026-11-17T09:54:20.038Z",
  completedRepsBySet: [],
  legacy: true,
  sessionSetCount: 15,
};

const recentSession: ExerciseLoggedSession = {
  sessionId: "h2",
  when: "2026-12-12T08:00:00.000Z",
  completedRepsBySet: [8, 8, 7],
  legacy: false,
  averageBpm: 140,
};

describe("Library detail logged sets", () => {
  it("shows recent sessions with History-style reps by set", () => {
    const html = detailHtml(exercise, { loggedSets: [recentSession] });
    expect(html).toContain("Logged sets");
    expect(html).toContain("Recent sessions");
    expect(html).toContain("8 / 8 / 7");
    expect(html).toContain("avg 140 bpm");
    expect(html.indexOf("Logged sets")).toBeGreaterThan(html.indexOf("Exercise"));
  });

  it("keeps legacy summaries readable", () => {
    const html = detailHtml(exercise, { loggedSets: [legacySession] });
    expect(html).toContain("15 sets that session (summary)");
    expect(html).toContain("per-set reps were not stored");
  });

  it("shows an empty note when there are no rows", () => {
    const html = detailHtml(exercise, { loggedSets: [] });
    expect(html).toContain("No logged sets for this move yet.");
  });
});
