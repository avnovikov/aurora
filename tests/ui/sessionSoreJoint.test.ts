/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requireExercise } from "../../src/data/exerciseGraph";
import { DEFAULT_PLAN_QUEUE, SESSION_TEMPLATES, templateToStarter } from "../../src/data/seed";
import type { AthleteState } from "../../src/plan/dayPreview";
import { loadExcluded } from "../../src/plan/exclusions";
import { planSession, type PlannedSession } from "../../src/rules/planSession";
import { leftOutHtml } from "../../src/ui/leftOutNote";
import { renderSessionView } from "../../src/ui/sessionView";
import { applyEasierWork, applyNeverAgainWork, athleteForPicks, dayExerciseIds, easierAvailable } from "../../src/ui/sessionWorkAdjust";
import { swapChoices } from "../../src/plan/dayEdits";
import { useMemoryStorage } from "../helpers/storage";

useMemoryStorage(() => ({ "aurora.poc.planQueue.v1": JSON.stringify(DEFAULT_PLAN_QUEUE) }));

const athlete: AthleteState = {
  memories: {},
  history: [],
  jointHistory: [],
  excluded: [],
  deloadActive: false,
};

function plan(templateId: string, joint?: string): PlannedSession {
  const template = SESSION_TEMPLATES.find(({ id }) => id === templateId)!;
  return planSession({ sleepQuality: "good", painJoints: joint ? [joint] : [] }, templateToStarter(template), {});
}

const spares = (id: string, joint: string): boolean => {
  const { joints } = requireExercise(id);
  return joints.length > 0 && !joints.includes(joint);
};

describe("changing a move while a joint is sore (#446)", () => {
  it.each(["knee", "hip", "lumbar", "shoulder"])("Swap, Easier and Never again all spare a sore %s", (joint) => {
    for (const { id } of SESSION_TEMPLATES) {
      const planned = plan(id, joint);
      planned.work.forEach((item, workIndex) => {
        const input = { planned, workIndex, athlete };
        const picks = swapChoices(item.exerciseId, athleteForPicks(input), dayExerciseIds(planned, workIndex));
        expect(picks.filter((pick) => !spares(pick.id, joint)).map(({ name }) => name)).toEqual([]);
        if (easierAvailable(input)) {
          expect(spares(applyEasierWork(input).planned.work[workIndex]!.exerciseId, joint)).toBe(true);
        }
        const after = applyNeverAgainWork(input);
        expect(spares(after.planned.work[workIndex]!.exerciseId, joint)).toBe(true);
      });
    }
  });

  it("never saves the sore joint's moves as excluded for good", () => {
    const planned = plan("tmpl_legs", "knee");
    applyNeverAgainWork({ planned, workIndex: 0, athlete });
    expect(loadExcluded()).toEqual([planned.work[0]!.exerciseId]);
  });

  it("offers the usual moves when nothing is sore", () => {
    expect(athleteForPicks({ planned: plan("tmpl_legs"), workIndex: 0, athlete })).toBe(athlete);
  });
});

describe("the left-out note (#446)", () => {
  it("names the moves and the joint, and is empty otherwise", () => {
    expect(leftOutHtml(plan("tmpl_legs"))).toBe("");
    const note = leftOutHtml(plan("tmpl_legs", "knee"));
    expect(note).toContain("Left out today: Bodyweight squat. It loads your sore knee, and no other move suits.");
    expect(leftOutHtml(plan("tmpl_legs", "hip"))).toContain("They load your sore hip");
  });
});

describe("a session with every move left out (#446)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const emptySession = (): PlannedSession => {
    const planned = plan("tmpl_skill_hs", "shoulder");
    expect(planned.work).toEqual([]);
    return { ...planned, warmup: planned.warmup.slice(0, 1) };
  };

  function finishWarmup(planned: PlannedSession) {
    const root = document.createElement("div");
    const onDone = vi.fn();
    renderSessionView(root, { planned, onDone });
    expect(root.querySelector("[data-left-out]")).not.toBeNull();
    for (let second = 0; second < 600 && !root.querySelector("[data-cooldown-skip]") && !onDone.mock.calls.length; second += 1) {
      vi.advanceTimersByTime(1000);
    }
    return { root, onDone };
  }

  it("goes from the warm-up to the cool-down offer and says why", () => {
    const { root, onDone } = finishWarmup(emptySession());
    expect(root.querySelector("[data-cooldown-offer] [data-left-out]")).not.toBeNull();
    root.querySelector<HTMLElement>("[data-cooldown-skip]")!.click();
    vi.advanceTimersByTime(1000);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("ends the session when there is no cool-down", () => {
    expect(finishWarmup({ ...emptySession(), cooldown: [] }).onDone).toHaveBeenCalledTimes(1);
  });
});
