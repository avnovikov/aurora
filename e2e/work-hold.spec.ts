import { expect, test } from "@playwright/test";
import {
  restRepsRow,
  stage,
  startSession,
  swipeUntilWorkHold,
  workHoldCue,
  workHoldLeft,
} from "./session";

test.beforeEach(async ({ page }) => {
  await startSession(page, { blockKind: "core" });
});

test.describe("work hold Stop + log", () => {
  test("starts on its own with ticking seconds and the hold hint", async ({ page }) => {
    const start = await swipeUntilWorkHold(page);
    await expect(workHoldLeft(page)).toHaveText(String(start));
    await expect(page.getByText(/Log saves the seconds in the Log field/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();

    await page.clock.runFor(2000);
    await expect(workHoldLeft(page)).toHaveText(String(start - 2));
  });

  test("ticks the countdown with an empty cue line (voice-only schedule)", async ({
    page,
  }) => {
    const start = await swipeUntilWorkHold(page);
    expect(start).toBeGreaterThanOrEqual(6);

    if (start >= 11) {
      const halfwayAt = Math.ceil(start / 2);
      await page.clock.runFor((start - halfwayAt) * 1000);
      await expect(workHoldLeft(page)).toHaveText(String(halfwayAt));
      await expect(workHoldCue(page)).toHaveText("");

      await page.clock.runFor((halfwayAt - 5) * 1000);
    } else {
      await page.clock.runFor((start - Math.min(5, start)) * 1000);
    }

    const countFrom = Math.min(5, start);
    for (let n = countFrom; n >= 1; n -= 1) {
      await expect(workHoldLeft(page)).toHaveText(String(n));
      await expect(workHoldCue(page)).toHaveText("");
      await page.clock.runFor(1000);
    }
  });

  test("stays on work past zero, and Stop leaves the Log field for Log to save", async ({ page }) => {
    const start = await swipeUntilWorkHold(page);
    await page.clock.runFor(start * 1000 + 2000);
    await expect(workHoldLeft(page)).toHaveText(String(start + 2));
    await expect(stage(page, "work")).toBeVisible();

    await page.getByRole("button", { name: "Stop" }).click();
    await expect(page.getByRole("button", { name: "Stop" })).toBeDisabled();
    await expect(workHoldLeft(page)).toHaveText(String(start + 2));
    await expect(page.locator(".hold-log-row .reps-edit")).toHaveText(String(start));

    await page.getByRole("button", { name: "Log set" }).click();
    await expect(restRepsRow(page).locator(".reps-edit")).toHaveText(String(start));
  });
});
