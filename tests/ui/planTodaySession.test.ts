import { describe, expect, it } from "vitest";
import { DEFAULT_PLAN_QUEUE, SESSION_TEMPLATES } from "../../src/data/seed";
import { savePlanQueue } from "../../src/plan/queue";
import { loadScheduleOverride } from "../../src/plan/scheduleOverride";
import { loadProfile } from "../../src/settings/profile";
import { planTodaySession } from "../../src/ui/planTodaySession";
import { useMemoryStorage } from "../helpers/storage";

const legs = SESSION_TEMPLATES.find((t) => t.name === "Legs")!;
const bars = SESSION_TEMPLATES.find((t) => t.name === "Bars")!;

describe("planTodaySession", () => {
  useMemoryStorage(() => ({}));

  it("plans the queue head without changing the override", () => {
    savePlanQueue(structuredClone(DEFAULT_PLAN_QUEUE));
    const planned = planTodaySession(
      { sleepQuality: "good", painJoints: [] },
      { light: false },
      loadProfile(),
    );
    expect(planned.programId).toBe(DEFAULT_PLAN_QUEUE.items[0]);
    expect(loadScheduleOverride()).toBeNull();
    expect(planned.lightDay).toBe(false);
  });

  it("saves a Then-N override and plans that template", () => {
    savePlanQueue({ items: [legs.id, bars.id] });
    const planned = planTodaySession(
      { sleepQuality: "fair", painJoints: [] },
      { light: false, templateId: bars.id },
      loadProfile(),
    );
    expect(loadScheduleOverride()?.templateId).toBe(bars.id);
    expect(planned.programId).toBe(bars.id);
  });

  it("forces a light day from Today with the Today reason", () => {
    savePlanQueue({ items: [legs.id] });
    const planned = planTodaySession(
      { sleepQuality: "good", painJoints: [] },
      { light: true },
      loadProfile(),
    );
    expect(planned.lightDay).toBe(true);
    expect(planned.work.some((item) => item.ruleIds.includes("light_day"))).toBe(true);
    expect(planned.work[0]?.reason).toContain("light day from Today");
    expect(planned.work[0]?.reason).not.toContain("warmup pulse");
  });
});
