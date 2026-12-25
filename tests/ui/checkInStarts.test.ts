/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import { SESSION_TEMPLATES } from "../../src/data/seed";
import {
  checkInModelFor,
  renderCheckIn,
  type CheckInModel,
} from "../../src/ui/checkIn";

const legs = SESSION_TEMPLATES.find((t) => t.name === "Legs")!;
const bars = SESSION_TEMPLATES.find((t) => t.name === "Bars")!;
const skill = SESSION_TEMPLATES.find((t) => t.name === "Skill")!;

function model(over: Partial<CheckInModel> = {}): CheckInModel {
  return {
    ...checkInModelFor(legs, [legs, bars, skill]),
    ...over,
  };
}

function mount(over: Partial<CheckInModel> = {}) {
  const root = document.createElement("div");
  const onStart = vi.fn();
  renderCheckIn(root, { onStart }, model(over));
  return { root, onStart };
}

function pickSleep(root: HTMLElement, value = "fair"): void {
  root.querySelector<HTMLButtonElement>(`[data-sleep-value="${value}"]`)?.click();
}

describe("renderCheckIn start wiring", () => {
  it("keeps every start disabled until sleep is picked", () => {
    const { root, onStart } = mount();
    const starts = root.querySelectorAll<HTMLButtonElement>(
      "[data-start], [data-start-light], [data-start-later]",
    );
    expect(starts).toHaveLength(4);
    expect([...starts].every((button) => button.disabled)).toBe(true);
    root.querySelector<HTMLButtonElement>("[data-start]")?.click();
    expect(onStart).not.toHaveBeenCalled();
  });

  it("enables Start, Light day and Then buttons after sleep", () => {
    const { root } = mount();
    pickSleep(root);
    const starts = root.querySelectorAll<HTMLButtonElement>(
      "[data-start], [data-start-light], [data-start-later]",
    );
    expect([...starts].every((button) => !button.disabled)).toBe(true);
    expect(root.querySelector("[data-start-hint]")).toBeNull();
  });

  it("Start reports full dose with no template override", () => {
    const { root, onStart } = mount();
    pickSleep(root, "good");
    root.querySelector<HTMLButtonElement>("[data-start]")?.click();
    expect(onStart).toHaveBeenCalledWith(
      { sleepQuality: "good", painJoints: [] },
      { light: false },
    );
  });

  it("Light day reports light: true", () => {
    const { root, onStart } = mount();
    pickSleep(root);
    root.querySelector<HTMLButtonElement>("[data-start-light]")?.click();
    expect(onStart).toHaveBeenCalledWith(
      { sleepQuality: "fair", painJoints: [] },
      { light: true },
    );
  });

  it("Then 2 and Then 3 pass their template ids", () => {
    const { root, onStart } = mount();
    pickSleep(root);
    root.querySelector<HTMLButtonElement>(`[data-start-later="${bars.id}"]`)?.click();
    expect(onStart).toHaveBeenCalledWith(
      { sleepQuality: "fair", painJoints: [] },
      { light: false, templateId: bars.id },
    );
    onStart.mockClear();
    root.querySelector<HTMLButtonElement>(`[data-start-later="${skill.id}"]`)?.click();
    expect(onStart).toHaveBeenCalledWith(
      { sleepQuality: "fair", painJoints: [] },
      { light: false, templateId: skill.id },
    );
  });

  it("includes toggled pain joints on every start choice", () => {
    const { root, onStart } = mount();
    pickSleep(root);
    root.querySelector<HTMLButtonElement>('[data-joint="elbow"]')?.click();
    root.querySelector<HTMLButtonElement>("[data-start-light]")?.click();
    expect(onStart).toHaveBeenCalledWith(
      { sleepQuality: "fair", painJoints: ["elbow"] },
      { light: true },
    );
  });

  it("omits Then buttons when later is empty", () => {
    const { root, onStart } = mount({ later: [] });
    expect(root.querySelectorAll("[data-start-later]")).toHaveLength(0);
    pickSleep(root);
    root.querySelector<HTMLButtonElement>("[data-start]")?.click();
    expect(onStart).toHaveBeenCalledTimes(1);
  });
});
