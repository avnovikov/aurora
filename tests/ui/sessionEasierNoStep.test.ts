/** @vitest-environment happy-dom */
import { describe, expect, it } from "vitest";
import { DEFAULT_PLAN_QUEUE, SESSION_TEMPLATES, templateToStarter } from "../../src/data/seed";
import { displayExerciseName } from "../../src/library/displayName";
import { easierChoice } from "../../src/plan/dayEdits";
import type { Readiness } from "../../src/domain/types";
import { planSession } from "../../src/rules/planSession";
import { loadAthleteState } from "../../src/ui/athleteState";
import { renderSessionView } from "../../src/ui/sessionView";
import { dayExerciseIds } from "../../src/ui/sessionWorkAdjust";
import { useMemoryStorage } from "../helpers/storage";

useMemoryStorage(() => ({ "aurora.poc.planQueue.v1": JSON.stringify(DEFAULT_PLAN_QUEUE) }));

const readiness: Readiness = { sleepQuality: "good", restingHrBpm: 58, painJoints: [] };

describe("Easier with no easier step, mid-exercise", () => {
  it("shows the status and stays on the current set", () => {
    const template = SESSION_TEMPLATES.find((item) => item.id === "tmpl_legs")!;
    const planned = planSession(readiness, templateToStarter(template), {});
    const athlete = loadAthleteState();
    const item = planned.work.find(
      (work, index) => work.dose.sets > 1 && !easierChoice(work.exerciseId, athlete, dayExerciseIds(planned, index)),
    )!;
    planned.work = [item];
    planned.warmup = [];
    const root = document.createElement("div");
    renderSessionView(root, { planned, onDone: () => undefined });
    const click = (selector: string) => root.querySelector<HTMLElement>(selector)!.click();
    click("[data-log-set]");
    click("[data-rest-skip]");
    const before = root.querySelector(".session-hero")!.textContent!.replace(/\s+/g, " ");
    expect(before).toMatch(/set 2/i);

    click("[data-work-easier]");

    expect(root.textContent).toContain(`No easier step for ${displayExerciseName(item.exerciseName)}`);
    expect(root.querySelector(".session-hero")!.textContent!.replace(/\s+/g, " ")).toMatch(/set 2/i);
  });
});
