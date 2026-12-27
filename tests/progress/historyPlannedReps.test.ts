import { describe, expect, it } from "vitest";
import type { HistoryEntry } from "../../src/domain/program";
import { EXERCISE_GRAPH } from "../../src/data/exerciseGraph";
import { buildHistorySessionBlocks } from "../../src/progress/historySessionBlocks";
import { buildHistoryWeeks } from "../../src/progress/historyWeeks";
import { historyWeeksHtml } from "../../src/progress/historyWeeksPresent";

const AT = "2026-12-27T11:30:00.000Z";

function historyHtml(keepsPlan: boolean): string {
  const sets = [10, 8, 9].map((completedReps, index) => ({
    exerciseId: "ntc_australian_chin_up", setIndex: index + 1, prescribedReps: 7, completedReps, loggedAt: AT, stopReason: "completed",
  }));
  const session: HistoryEntry = {
    id: "h1", completedAt: AT, templateId: "t", templateName: "T", evaluation: "on_target", setCount: 3,
    exerciseIds: ["ntc_australian_chin_up"], sets, ...(keepsPlan ? { keepsPlan: true as const } : {}),
  };
  const { blocks } = buildHistorySessionBlocks({ history: [session], graph: EXERCISE_GRAPH });
  return historyWeeksHtml(buildHistoryWeeks({ blocks, now: new Date(AT) }));
}

describe("planned next to actual in History (#459)", () => {
  it("shows the plan when the session kept it", () => {
    expect(historyHtml(true)).toContain("10 / 8 / 9");
    expect(historyHtml(true)).toContain("plan 7");
  });

  it("claims no plan for older sessions, which stored the athlete's edits", () => {
    expect(historyHtml(false)).not.toContain("plan 7");
  });
});
