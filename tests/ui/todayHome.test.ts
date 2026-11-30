import { describe, expect, it } from "vitest";
import { SESSION_TEMPLATES } from "../../src/data/seed";
import { JOINT_IDS, JOINT_LABEL } from "../../src/settings/jointHistory";
import { checkInHtml, checkInModelFor } from "../../src/ui/checkIn";
import { comingUpHtml } from "../../src/ui/comingUp";
import { overrideControlsHtml } from "../../src/ui/overrideControls";
import { todayHomeHtml } from "../../src/ui/todayHome";
import { useMemoryStorage } from "../helpers/storage";

const legs = SESSION_TEMPLATES.find((t) => t.name === "Legs")!;
const bars = SESSION_TEMPLATES.find((t) => t.name === "Bars")!;
const skill = SESSION_TEMPLATES.find((t) => t.name === "Skill")!;
const model = (over: Partial<Parameters<typeof todayHomeHtml>[0]> = {}) => ({
  next: legs,
  isOverride: false,
  upcoming: [legs, legs, bars],
  deloadActive: false,
  overrideHtml: "",
  ...over,
});
const count = (html: string, needle: string) => html.split(needle).length - 1;
const checkIn = checkInHtml(checkInModelFor(legs, [legs, bars, skill]));

describe("Today page", () => {
  const html = todayHomeHtml(model());

  it("shows an empty state when nothing is planned", () => {
    const empty = todayHomeHtml(model({ next: null, upcoming: [] }));
    expect(empty).toContain("Nothing planned yet");
    expect(empty).toContain("data-open-plan");
    expect(empty).not.toContain("data-checkin");
  });

  it("has one h1 and names today's session once, in the card", () => {
    expect(count(html, "<h1")).toBe(1);
    expect(html).toContain('<h2 id="today-session">Lower body</h2>');
    expect(html).toContain("Next up");
    expect(html.indexOf("today-card")).toBeLessThan(html.indexOf("data-checkin"));
  });

  it("reads top-down: title, Next up with the duration on its row, name, goal, warm-up", () => {
    const order = [
      "Aurora · Rassvet",
      "<h1",
      'class="today-nextrow"',
      "Next up",
      'class="today-duration"',
      'id="today-session"',
      ">Toward ",
      "data-warmup-preview",
    ].map((needle) => html.indexOf(needle));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    const nextRow = html.slice(html.indexOf('class="today-nextrow"'), html.indexOf('id="today-session"'));
    expect(nextRow).toMatch(/Next up<\/p>\s*<p[^>]*>≈ \d+ min<\/p>/);
  });

  it("puts the check-in in its own panel after the reading area, then Coming up and the override", () => {
    expect(html).toMatch(/<section[^>]*aria-label="Check-in">[\s\S]*data-today-pulse[\s\S]*<div data-checkin><\/div>\s*<\/section>/);
    expect(html.indexOf("today-read")).toBeLessThan(html.indexOf("today-act"));
    const withOverride = todayHomeHtml(model({ overrideHtml: "<details data-override-controls></details>" }));
    expect(withOverride.indexOf("data-checkin")).toBeLessThan(withOverride.indexOf("data-forecast"));
    expect(withOverride.indexOf("data-forecast")).toBeLessThan(withOverride.indexOf("data-override-controls"));
  });

  it("does not repeat today's session in Coming up", () => {
    const comingUp = html.slice(html.indexOf("coming-up"));
    expect(comingUp).toContain("Then 2");
    expect(comingUp).toContain("Then 3");
    expect(comingUp).not.toContain("Next up");
    expect(count(comingUp, "<li>")).toBe(2);
  });

  it("keeps the warm-up and cool-down preview from #38 in the card", () => {
    expect(html).toMatch(/data-warmup-preview>Warm-up · beginner · \d+ min/);
    expect(html.indexOf("data-warmup-preview")).toBeLessThan(html.indexOf("data-checkin"));
  });

  it("places the pulse row above check-in so the strap connects before Start", () => {
    expect(html).toContain("data-today-pulse");
    expect(html.indexOf("data-today-pulse")).toBeLessThan(html.indexOf("data-checkin"));
  });

  it("shows the warm-up level picked for today", () => {
    expect(todayHomeHtml(model({ warmupLevel: "intermediate" }))).toMatch(
      /data-warmup-preview>Warm-up · intermediate · \d+ min/,
    );
  });

  it("labels an override as today instead", () => {
    expect(todayHomeHtml(model({ isOverride: true, next: bars }))).toContain("Today instead");
  });

  it("shows the deload note inside the card only while active", () => {
    expect(html).not.toContain("data-deload-note");
    const deload = todayHomeHtml(model({ deloadActive: true }));
    expect(deload.indexOf("data-deload-note")).toBeLessThan(deload.indexOf("data-checkin"));
  });

  it("explains block letters A B C under the fold", () => {
    expect(html).toContain("today-letter-legend");
    expect(html).toContain("A · Working day");
    expect(html).toContain("B · Easier day");
    expect(html).toContain("C · Focus day");
    expect(html.indexOf("data-checkin")).toBeLessThan(html.indexOf("today-letter-legend"));
  });
});

describe("checkInModelFor", () => {
  it("omits Then buttons when only today is upcoming", () => {
    expect(checkInModelFor(legs, [legs]).later).toEqual([]);
    expect(checkInModelFor(legs, []).later).toEqual([]);
  });

  it("labels only the next two forecast days as Then 2 and Then 3", () => {
    const one = checkInModelFor(legs, [legs, bars]);
    expect(one.later).toHaveLength(1);
    expect(one.later[0]).toEqual({
      templateId: bars.id,
      label: expect.stringMatching(/^Then 2 ·/),
    });
    const many = checkInModelFor(legs, [legs, bars, skill, legs]);
    expect(many.later.map((item) => item.templateId)).toEqual([bars.id, skill.id]);
  });
});

describe("check-in", () => {
  const html = checkIn;

  it("names the session on Start and explains why it starts disabled", () => {
    expect(html).toMatch(/data-start disabled>Start Lower body</);
    expect(html).toContain("Pick how you slept to start.");
  });

  it("offers a quiet Light day start for the same session", () => {
    expect(html).toMatch(/data-start-light disabled>Lower body Light day</);
    expect(html).not.toContain("Same moves, fewer sets");
  });

  it("offers Then 2 and Then 3 for the next planned queue days", () => {
    expect(html).toContain(`data-start-later="${bars.id}"`);
    expect(html).toContain(`data-start-later="${skill.id}"`);
    expect(html).toMatch(new RegExp(`data-start-later="${bars.id}"[^>]*>Then 2 ·`));
    expect(html).toMatch(new RegExp(`data-start-later="${skill.id}"[^>]*>Then 3 ·`));
  });

  it("drops the developer note and the duplicate branding", () => {
    expect(html).not.toMatch(/Wi.?Fi|the Mac|Rassvet|<h1/);
  });

  it("says Lower back, like the rest of the app, and marks pain as optional", () => {
    expect(html).toContain(">Lower back<");
    expect(html).not.toContain(">Lumbar<");
    expect(html).toContain("Optional");
  });

  it("uses accessible chips: pick-one for sleep, toggles for pain", () => {
    expect(count(html, 'data-sleep-value="')).toBe(3);
    expect(html).toMatch(/data-sleep-value="good" class="" aria-pressed="false"/);
    expect(count(html, 'data-kind="toggle"')).toBe(JOINT_IDS.length);
    expect(html).toMatch(/role="group" aria-label="How did you sleep\?"/);
  });

  it("offers every joint the rest of the app knows, including Elbow", () => {
    for (const joint of JOINT_IDS) {
      expect(html).toContain(`data-joint="${joint}"`);
      expect(html).toContain(`>${JOINT_LABEL[joint]}<`);
    }
  });

  it("lays sleep out as a row of three and pain as a grid", () => {
    expect(html).toMatch(/<div class="today-sleep" role="group" aria-label="How did you sleep\?">/);
    expect(html).toMatch(/<div class="today-pain" role="group" aria-label="Any pain today\?">/);
  });

  it("links Start to its hint and keeps the hints under the start stack", () => {
    const hintId = /<button[^>]*aria-describedby="([^"]+)"[^>]*data-start disabled>/.exec(html)?.[1];
    expect(hintId).toBeTruthy();
    expect(html).toMatch(new RegExp(`<p[^>]*id="${hintId}" data-start-hint>Pick how you slept to start.</p>`));
    expect(html.indexOf("data-start ")).toBeLessThan(html.indexOf("data-start-hint"));
    expect(html).toContain("Starting turns on the coach's voice, so keep the sound up.");
  });
});

describe("coming up", () => {
  it("lists the sessions after today's", () => {
    const html = comingUpHtml([legs, bars]);
    expect(html).toContain("Upper body");
    expect(html).not.toContain(">Lower body<");
  });

  it("is empty when only today's session is queued, and explains an empty queue", () => {
    expect(comingUpHtml([legs])).toBe("");
    expect(comingUpHtml([])).toContain("Queue empty");
  });
});

describe("train something else today", () => {
  useMemoryStorage(() => ({ "aurora.poc.planQueue.v1": JSON.stringify({ items: [legs.id] }) }));

  it("is a collapsed panel with short chips, minus today's own session", () => {
    const html = overrideControlsHtml(null);
    expect(html).toMatch(/<details class="lib-filters override-controls" data-override-controls>/);
    expect(html).toContain("<summary>Train something else today</summary>");
    expect(html).toContain(`data-override="${bars.id}"`);
    expect(html).not.toContain(`data-override="${legs.id}"`);
    expect(html).not.toContain("instead today</button>");
  });

  it("opens, names the choice and offers a way back while an override is active", () => {
    const html = overrideControlsHtml({ templateId: bars.id });
    expect(html).toMatch(/data-override-controls open>/);
    expect(html).toContain("Train something else today · Upper body");
    expect(html).toMatch(new RegExp(`data-override="${bars.id}" class="selected" aria-pressed="true"`));
    expect(html).toContain("Back to the plan");
  });
});
