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
});
