/** @vitest-environment happy-dom */
import { describe, expect, it } from "vitest";
import { DEFAULT_PLAN_QUEUE } from "../../src/data/seed";
import { EXERCISE_GRAPH } from "../../src/data/exerciseGraph";
import { resolveExerciseTiming } from "../../src/domain/timing";
import { emptyMemory, saveMemories } from "../../src/session/history";
import { shellHtml } from "../../src/ui/sessionChalk";
import { useMemoryStorage } from "../helpers/storage";
import { planLegs, workRest, workView } from "../helpers/restScreen";

useMemoryStorage(() => ({ "aurora.poc.planQueue.v1": JSON.stringify(DEFAULT_PLAN_QUEUE) }));

describe("work screen personal best", () => {
  it("shows quiet PB under the dose when memory has bestReps", () => {
    const planned = planLegs();
    const item = planned.work[0]!;
    saveMemories({
      [item.exerciseId]: { ...emptyMemory(item.exerciseId), bestReps: 12 },
    });
    const root = document.createElement("div");
    root.innerHTML = shellHtml(planned, workView(planned));
    const pb = root.querySelector("[data-session-pb]");
    expect(pb).not.toBeNull();
    const hold =
      resolveExerciseTiming(EXERCISE_GRAPH[item.exerciseId]!).effort === "hold";
    expect(pb!.textContent).toMatch(hold ? /^PB 12s$/ : /^PB 12 reps( · \d+ for \w+)?$/);
    const html = root.innerHTML;
    const doseIdx = Math.max(html.indexOf("session-dose"), html.indexOf("work-reps-row"));
    expect(doseIdx).toBeGreaterThan(-1);
    expect(html.indexOf("data-session-pb")).toBeGreaterThan(doseIdx);
  });

  it("hides PB when there is no best", () => {
    const planned = planLegs();
    saveMemories({});
    const root = document.createElement("div");
    root.innerHTML = shellHtml(planned, workView(planned));
    expect(root.querySelector("[data-session-pb]")).toBeNull();
  });

  it("does not show work PB on rest", () => {
    const planned = planLegs();
    const item = planned.work[0]!;
    saveMemories({
      [item.exerciseId]: { ...emptyMemory(item.exerciseId), bestReps: 12 },
    });
    const root = document.createElement("div");
    root.innerHTML = shellHtml(planned, workRest(planned));
    expect(root.querySelector("[data-session-pb]")).toBeNull();
  });
});
