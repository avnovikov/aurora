/** @vitest-environment happy-dom */
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_PLAN_QUEUE } from "../../src/data/seed";
import { displayExerciseName } from "../../src/library/displayName";
import { wireSessionControls } from "../../src/ui/sessionControls";
import { startRestTimer } from "../../src/ui/sessionRest";
import type { ViewState } from "../../src/ui/sessionTypes";
import { useMemoryStorage } from "../helpers/storage";
import { handlers, mount, planLegs, workRest, warmupGap } from "../helpers/restScreen";

vi.mock("../../src/voice/coachVoice", () => ({
  speakExactLine: vi.fn(async () => undefined),
}));

useMemoryStorage(() => ({ "aurora.poc.planQueue.v1": JSON.stringify(DEFAULT_PLAN_QUEUE) }));

describe("rest: end it without a swipe", () => {
  it("work rest has a Start set button in the bottom bar that ends the rest", () => {
    const planned = planLegs();
    const state = workRest(planned);
    const root = mount(planned, state);
    const button = root.querySelector<HTMLButtonElement>("footer.session-bar button[data-rest-skip]");
    expect(button).not.toBeNull();
    expect(button!.textContent?.trim()).toBe("Start set 2");
    const h = handlers();
    wireSessionControls(root, planned, state, h);
    button!.click();
    expect(h.onSkipRest).toHaveBeenCalledOnce();
  });

  it("warm-up gap has a Start now button that ends the gap", () => {
    const planned = planLegs();
    const state = warmupGap(planned);
    const root = mount(planned, state);
    const button = root.querySelector<HTMLButtonElement>("footer.session-bar button[data-rest-skip]");
    expect(button).not.toBeNull();
    expect(button!.textContent?.trim()).toBe("Start now");
    const h = handlers();
    wireSessionControls(root, planned, state, h);
    button!.click();
    expect(h.onSkipRest).toHaveBeenCalledOnce();
  });

  it("keeps the swipe and names it as the other way", () => {
    const planned = planLegs();
    const root = mount(planned, workRest(planned));
    expect(root.querySelector('[data-swipe-stage="rest"]')).not.toBeNull();
    expect(root.querySelector("footer.session-bar .rest-hint")?.textContent).toBe("or swipe left");
  });

  it("work screen has no rest button", () => {
    const planned = planLegs();
    const state = workRest(planned);
    state.phase = "work";
    expect(mount(planned, state).querySelector("[data-rest-skip]")).toBeNull();
  });
});

describe("rest: structure for assistive tech", () => {
  it("announces the rest cue as a status", () => {
    const planned = planLegs();
    const cue = mount(planned, workRest(planned)).querySelector("[data-rest-cue]");
    expect(cue?.getAttribute("role")).toBe("status");
  });

  it("makes the phase word the heading and hides the decorative doodle", () => {
    const planned = planLegs();
    const root = mount(planned, workRest(planned));
    expect(root.querySelector("h1.session-phase")?.textContent).toBe("Rest");
    expect(root.querySelector(".rest-next-doodle")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("labels the next-set stepper and says what each button changes", () => {
    const planned = planLegs();
    const root = mount(planned, workRest(planned));
    const row = root.querySelector(".rest-reps-row");
    expect(row?.getAttribute("role")).toBe("group");
    expect(row?.getAttribute("aria-label")).toBe("Next set reps");
    expect(root.querySelector("[data-reps-minus]")?.getAttribute("aria-label")).toBe("One fewer rep");
    expect(root.querySelector("[data-reps-plus]")?.getAttribute("aria-label")).toBe("One more rep");
  });

  it("shows the next move in sentence case, not caps", () => {
    const planned = planLegs();
    const root = mount(planned, workRest(planned));
    const name = root.querySelector(".rest-next-move");
    expect(name?.textContent).toBe(displayExerciseName(planned.work[0]!.exerciseName));
    const uppercased = cssRules(SESSION_CSS).filter((rule) => /text-transform:\s*uppercase/.test(rule.body));
    expect(uppercased.some((rule) => /\.rest-next/.test(rule.selector))).toBe(false);
  });

  it("keeps 16px between the stepper and the hint under it", () => {
    const rule = cssRules(SESSION_CSS).find((r) => r.selector.trim() === ".session .session-read > .hint");
    expect(rule?.body).toMatch(/margin-top:\s*16px/);
  });

  it("gives the countdown a fixed width so the doodle does not move", () => {
    const rule = cssRules(SESSION_CSS).find((r) =>
      r.selector.trim() === ".session-dose--rest [data-rest-left]",
    );
    expect(rule?.body).toMatch(/min-width:\s*calc\(var\(--rest-digits/);
    const planned = planLegs();
    const left = mount(planned, workRest(planned)).querySelector<HTMLElement>("[data-rest-left]");
    expect(left?.style.getPropertyValue("--rest-digits").trim()).toBe("2");
  });

  it("sets the next-set reps in foreground, leaving the accent to the countdown", () => {
    const rule = cssRules(SESSION_CSS).find((r) => r.selector.trim() === ".session-bar .rest-reps-row .reps-edit");
    expect(rule?.body).toMatch(/color:\s*var\(--foreground\)/);
  });
});

describe("rest timer writes the cue only when it changes", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("leaves the cue node alone on plain ticks", () => {
    const root = document.createElement("div");
    root.innerHTML = `<span data-rest-left></span><p data-rest-cue role="status"></p>`;
    const cue = root.querySelector("[data-rest-cue]")!;
    let writes = 0;
    const proto = Object.getPrototypeOf(cue) as object;
    const descriptor = findDescriptor(proto, "textContent")!;
    Object.defineProperty(cue, "textContent", {
      get() {
        return descriptor.get!.call(this);
      },
      set(value: string) {
        writes += 1;
        descriptor.set!.call(this, value);
      },
    });
    const handle = startRestTimer(root, { restLeft: 30 } as ViewState, false, vi.fn());
    vi.advanceTimersByTime(10_000);
    handle.clear();
    expect(writes).toBe(0);
    expect(root.querySelector("[data-rest-left]")?.textContent).toBe("20");
  });
});

const SESSION_CSS = readFileSync(`${process.cwd()}/src/styles/session.css`, "utf8");

/** Flat rules only (no nesting): selector text and declaration body. */
function cssRules(css: string): Array<{ selector: string; body: string }> {
  const plain = css
    .split("/*")
    .map((chunk, i) => (i === 0 ? chunk : chunk.slice(chunk.indexOf("*/") + 2)))
    .join("");
  return plain
    .split("}")
    .filter((chunk) => chunk.includes("{"))
    .map((chunk) => {
      const [selector = "", body = ""] = chunk.split("{");
      return { selector, body };
    });
}

function findDescriptor(proto: object | null, key: string): PropertyDescriptor | undefined {
  while (proto) {
    const found = Object.getOwnPropertyDescriptor(proto, key);
    if (found) {
      return found;
    }
    proto = Object.getPrototypeOf(proto) as object | null;
  }
  return undefined;
}
