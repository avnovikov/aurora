import { describe, expect, it } from "vitest";
import { workRestTimedNext } from "../../src/ui/workRestPolicy";
import { cueSchedule } from "../../src/voice/restCue";

/**
 * Rest before hold work must keep 5→1 (#340). The hold timer lives on the
 * work screen; skipping rest counts made set 2+ feel like "no countdown".
 */
describe("rest before hold work", () => {
  it("does not skip rest counts before hold work", () => {
    expect(workRestTimedNext()).toBe(false);
  });

  it("schedules five through one then go when timedNext stays off", () => {
    const events = cueSchedule(90, {
      timedNext: workRestTimedNext(),
      random: () => 0,
    });

    expect(events.filter((event) => event.kind === "count").map((event) => event.lineId)).toEqual([
      "five",
      "four",
      "three",
      "two",
      "one",
    ]);
    expect(events.at(-1)?.kind).toBe("go");
  });
});
