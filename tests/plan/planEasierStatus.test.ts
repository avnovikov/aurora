/** @vitest-environment happy-dom */
import { describe, expect, it } from "vitest";
import { DEFAULT_PLAN_QUEUE } from "../../src/data/seed";
import { renderPlanView } from "../../src/ui/planView";
import { useMemoryStorage } from "../helpers/storage";

useMemoryStorage(() => ({ "aurora.poc.planQueue.v1": JSON.stringify(DEFAULT_PLAN_QUEUE) }));

function mountPlan(): HTMLElement {
  const root = document.createElement("div");
  renderPlanView(root);
  return root;
}

function todayRow(root: HTMLElement, slotId: string): HTMLElement {
  return root.querySelector<HTMLElement>(`[data-day="0"] [data-slot="${slotId}"]`)!;
}

function planStatus(root: HTMLElement): string {
  return root.querySelector("[data-plan-status]")?.textContent?.trim() ?? "";
}

describe("Plan Easier status", () => {
  it("shows a visible status when the move has no easier step", () => {
    const root = mountPlan();
    const name = todayRow(root, "legs_hinge").querySelector(".plan-ex-name")!.textContent!.trim();
    todayRow(root, "legs_hinge").querySelector<HTMLElement>("[data-easier]")!.click();
    expect(planStatus(root)).toBe(`No easier step for ${name}`);
    expect(todayRow(root, "legs_hinge").querySelector(".plan-ex-name")!.textContent!.trim()).toBe(name);
  });

  it("changes the preview row and names from → to when an easier step exists", () => {
    const root = mountPlan();
    const row = todayRow(root, "legs_split");
    const fromName = row.querySelector(".plan-ex-name")!.textContent!.trim();
    const fromId = row.dataset.exercise;
    row.querySelector<HTMLElement>("[data-easier]")!.click();
    const after = todayRow(root, "legs_split");
    const toName = after.querySelector(".plan-ex-name")!.textContent!.trim();
    expect(after.dataset.exercise).not.toBe(fromId);
    expect(planStatus(root)).toBe(`Easier: ${fromName} → ${toName}`);
  });
});
