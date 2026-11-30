/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_PLAN_QUEUE } from "../../src/data/seed";
import { displayExerciseName } from "../../src/library/displayName";
import type { PlannedSession } from "../../src/rules/planSession";
import { startRestTimer } from "../../src/ui/sessionRest";
import type { ViewState } from "../../src/ui/sessionTypes";
import type { HeartRateZone } from "../../src/pulse/hrZones";
import { REST_EXTEND, REST_GO_ON } from "../../src/voice/lines";
import { useMemoryStorage } from "../helpers/storage";
import { baseState, mount, planLegs, warmupGap, workRest } from "../helpers/restScreen";

vi.mock("../../src/voice/coachVoice", () => ({
  speakExactLine: vi.fn(async () => undefined),
}));

useMemoryStorage(() => ({ "aurora.poc.planQueue.v1": JSON.stringify(DEFAULT_PLAN_QUEUE) }));

function workView(planned: PlannedSession): ViewState {
  const state = workRest(planned);
  state.phase = "work";
  state.setIndex = 1;
  return state;
}

describe("rest hero: number, then the next move as a caption beside its doodle", () => {
  it("shows the move name without 'next' and the set line, left of a tight doodle", () => {
    const planned = planLegs();
    const item = planned.work[0]!;
    const root = mount(planned, workRest(planned));
    const hero = root.querySelector('[data-swipe-stage="rest"] .session-hero')!;
    const row = hero.querySelector(".rest-next-row")!;
    expect(row.querySelector(".rest-next-move")?.textContent).toBe(displayExerciseName(item.exerciseName));
    expect(row.querySelector(".rest-next-set")?.textContent).toBe(`Set 2 of ${item.dose.sets}`);
    const doodle = row.querySelector(".rest-next-doodle");
    expect(doodle?.getAttribute("aria-hidden")).toBe("true");
    // Seconds first, then the row, then the cue.
    const html = hero.innerHTML;
    expect(html.indexOf("data-rest-left")).toBeLessThan(html.indexOf("rest-next-row"));
    expect(html.indexOf("rest-next-row")).toBeLessThan(html.indexOf("data-rest-cue"));
    expect(hero.textContent).not.toMatch(/\bnext\b/);
  });

  it("crops the rest doodle to its drawing (narrower than the square frame)", () => {
    const planned = planLegs();
    const root = mount(planned, workRest(planned));
    const box = root.querySelector(".rest-next-doodle svg")!.getAttribute("viewBox")!.split(" ").map(Number);
    expect(box[2]).toBeLessThan(box[3]!);
  });

  it("names the next station on a warm-up gap, with no set line", () => {
    const planned = planLegs();
    const state = warmupGap(planned);
    const next = planned.warmup[state.warmupIndex + 1]!;
    const root = mount(planned, state);
    expect(root.querySelector(".rest-next-move")?.textContent).toBe(displayExerciseName(next.name));
    expect(root.querySelector(".rest-next-set")).toBeNull();
  });
});

describe("rest bar: stepper, Start, hint — all in thumb reach", () => {
  it("puts the next-set stepper in the bar above Start on work rest", () => {
    const planned = planLegs();
    const root = mount(planned, workRest(planned));
    const bar = root.querySelector("footer.session-bar")!;
    const row = bar.querySelector(".rest-reps-row")!;
    expect(row.getAttribute("role")).toBe("group");
    expect(row.getAttribute("aria-label")).toBe("Next set reps");
    expect(row.querySelector(".reps-edit")?.textContent).toBe(String(planned.work[0]!.dose.reps));
    expect(row.querySelector(".rest-reps-unit")?.textContent).toBe("reps");
    const html = bar.innerHTML;
    expect(html.indexOf("rest-reps-row")).toBeLessThan(html.indexOf("data-rest-skip"));
    expect(html.indexOf("data-rest-skip")).toBeLessThan(html.indexOf("or swipe left"));
    expect(root.querySelector('[data-swipe-stage="rest"] .rest-reps-row')).toBeNull();
  });

  it("has only Start now and the hint on a warm-up gap", () => {
    const planned = planLegs();
    const bar = mount(planned, warmupGap(planned)).querySelector("footer.session-bar")!;
    expect(bar.querySelector(".rest-reps-row")).toBeNull();
    expect(bar.querySelector("[data-rest-skip]")?.textContent?.trim()).toBe("Start now");
    expect(bar.textContent).toContain("or swipe left");
  });
});

describe("pulse line only during the warm-up", () => {
  it("shows the pulse chip on warm-up stations and gaps", () => {
    const planned = planLegs();
    const station = baseState(planned);
    station.phase = "warmup";
    station.warmupIndex = 0;
    expect(mount(planned, station).querySelector(".pulse-chip")).not.toBeNull();
    expect(mount(planned, warmupGap(planned)).querySelector(".pulse-chip")).not.toBeNull();
  });

  it("hides it on work and rest once the warm-up is over, keeping Strap", () => {
    const planned = planLegs();
    for (const state of [workView(planned), workRest(planned)]) {
      const root = mount(planned, state);
      expect(root.querySelector(".pulse-chip"), state.phase).toBeNull();
      expect(root.querySelector("footer.session-bar .strap"), state.phase).not.toBeNull();
    }
  });
});

describe("header during rest", () => {
  it("marks the shell as resting and drops the next block from the block line", () => {
    const planned = planLegs();
    const rest = mount(planned, workRest(planned));
    expect(rest.querySelector("main.session")?.classList.contains("session--rest")).toBe(true);
    expect(rest.querySelector(".chalk-now")?.textContent).not.toMatch(/next/);
    const work = mount(planned, workView(planned));
    expect(work.querySelector("main.session")?.classList.contains("session--rest")).toBe(false);
    expect(work.querySelector(".chalk-now")?.textContent).toMatch(/next/);
  });
});

describe("rest timer: go-on accent and the last-5-s stepper lock", () => {
  let zone: HeartRateZone | null = null;

  beforeEach(() => {
    vi.useFakeTimers();
    zone = null;
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  function restDom(): HTMLElement {
    const root = document.createElement("div");
    root.innerHTML = `<span data-rest-left></span><p data-rest-cue role="status"></p>
      <button data-reps-minus></button><button data-reps-plus></button>`;
    return root;
  }

  it("flags the go-on offer on the root, and drops the flag for the extension and on clear", () => {
    const root = restDom();
    zone = "easy";
    const state = { restLeft: 30 } as ViewState;
    const handle = startRestTimer(root, state, false, vi.fn(), { readZone: () => zone });
    vi.advanceTimersByTime(1000);
    expect(root.querySelector("[data-rest-cue]")?.textContent).toBe(REST_GO_ON.text);
    expect(root.hasAttribute("data-rest-go-on")).toBe(true);
    zone = "hard";
    vi.advanceTimersByTime(29_000);
    expect(root.querySelector("[data-rest-cue]")?.textContent).toBe(REST_EXTEND.text);
    expect(root.hasAttribute("data-rest-go-on")).toBe(false);
    handle.clear();
    expect(root.hasAttribute("data-rest-go-on")).toBe(false);
  });

  it("disables the stepper in the last 5 s and frees it again after an extension", () => {
    const root = restDom();
    const minus = root.querySelector<HTMLButtonElement>("[data-reps-minus]")!;
    const plus = root.querySelector<HTMLButtonElement>("[data-reps-plus]")!;
    const state = { restLeft: 10 } as ViewState;
    zone = "hard";
    const handle = startRestTimer(root, state, false, vi.fn(), { readZone: () => zone });
    vi.advanceTimersByTime(4000); // 6 left
    expect(minus.disabled).toBe(false);
    vi.advanceTimersByTime(1000); // 5 left
    expect(minus.disabled).toBe(true);
    expect(plus.disabled).toBe(true);
    vi.advanceTimersByTime(5000); // 0 → still hard → extended
    expect(state.restLeft).toBeGreaterThan(5);
    expect(minus.disabled).toBe(false);
    handle.clear();
  });
});
