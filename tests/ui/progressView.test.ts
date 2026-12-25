/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it } from "vitest";
import { SKILL_TIER_BLURBS, SKILL_TIER_LABELS, SKILL_TIERS } from "../../src/domain/skillTier";
import { renderProgressView } from "../../src/ui/progressView";
import { useMemoryStorage } from "../helpers/storage";

useMemoryStorage();

describe("progressView norms and tier legend (#271)", () => {
  beforeEach(() => {
    document.body.innerHTML = `<div id="root"></div>`;
  });

  it("labels Endura men 20–29 and defines each tier in plain language", () => {
    const root = document.getElementById("root")!;
    renderProgressView(root);

    const norms = root.querySelector("[data-progress-norms]");
    expect(norms?.textContent).toMatch(/Endura bodyweight norms for men aged 20–29/);

    const legend = root.querySelector("[data-tier-legend]");
    expect(legend?.querySelector(".chain-title")?.textContent).toBe("What each level means");
    for (const tier of SKILL_TIERS) {
      expect(legend?.textContent).toContain(SKILL_TIER_LABELS[tier]);
      expect(legend?.textContent).toContain(SKILL_TIER_BLURBS[tier]);
    }
  });

  it("places the tier legend after the main Progress sections (#355)", () => {
    const root = document.getElementById("root")!;
    renderProgressView(root);
    const main = root.querySelector("main.progress-shell")!;
    const children = [...main.children];
    const legendIdx = children.findIndex((el) => el.matches("[data-tier-legend]"));
    const normsIdx = children.findIndex((el) => el.matches("[data-progress-norms]"));
    const profileIdx = children.findIndex((el) =>
      el.matches(".progress-card") && el.textContent?.includes("Level profile"),
    );
    const readyIdx = children.findIndex((el) =>
      el.matches(".progress-card") && el.textContent?.includes("Current readiness"),
    );
    expect(legendIdx).toBeGreaterThan(-1);
    expect(normsIdx).toBeGreaterThan(-1);
    expect(profileIdx).toBeGreaterThan(-1);
    expect(readyIdx).toBeGreaterThan(-1);
    expect(normsIdx).toBeLessThan(profileIdx);
    expect(legendIdx).toBeGreaterThan(readyIdx);
  });
});
