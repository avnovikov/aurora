import { describe, expect, it } from "vitest";
import { SEED_GRAPH } from "../../src/data/seed";
import { detailHtml } from "../../src/library/libraryDetail";
import { collectTemplateTargetIds } from "../../src/library/targets";

describe("detailHtml", () => {
  it("renders cues, pattern, and progression links for pull-up", () => {
    const exercise = SEED_GRAPH.pullup;
    const targets = collectTemplateTargetIds();
    const html = detailHtml(exercise, { targetIds: targets, catalogueById: SEED_GRAPH });
    expect(html).toContain("Pull-up");
    // Raw seed entry (not enriched), so no level or gear yet: area and primary muscle only.
    expect(html).toMatch(/class="lib-meta">Upper body · Back</);
    expect(html).toContain("data-lib-back");
    expect(html).toContain("data-back-swipe");
    expect(html).toContain("Target");
    expect(html).toContain("data-chain-id=");
    expect(html).toContain("Your level");
    expect(html).toContain("data-skill-tier");
    expect(html).toContain("Standards");
  });

  it("omits target badge for non-target warm-ups", () => {
    const exercise = SEED_GRAPH.pulse_raiser_march;
    const targets = collectTemplateTargetIds();
    const html = detailHtml(exercise, { targetIds: targets, catalogueById: SEED_GRAPH });
    expect(html).not.toContain("lib-badge");
  });

  it("pre-selects only declaredTier, not an effective inferred/plan tier (#116)", () => {
    const exercise = SEED_GRAPH.pullup;
    const html = detailHtml(exercise, {
      catalogueById: SEED_GRAPH,
      memory: { skillTier: "advanced" },
    });
    expect(html).toMatch(/<option value="beginner"\s+selected>/);
    expect(html).toContain("data-effective-level");
    expect(html).toContain("Effective level · Advanced");
    expect(html).not.toMatch(/<option value="advanced"\s+selected>/);
  });

  it.each([
    {
      name: "log-raised intermediate",
      loggedTier: "intermediate" as const,
      skillTier: "intermediate" as const,
      selected: "intermediate",
      standardLabel: "Intermediate",
      notSelected: "beginner" as const,
    },
    {
      name: "older log stays beginner",
      loggedTier: "beginner" as const,
      skillTier: "beginner" as const,
      selected: "beginner",
      standardLabel: "Beginner",
    },
    {
      name: "newer log raises to advanced",
      loggedTier: "advanced" as const,
      skillTier: "advanced" as const,
      selected: "advanced",
      standardLabel: "Advanced",
    },
  ])(
    "Your level follows log-updated skillTier: $name (#303)",
    ({ loggedTier, skillTier, selected, standardLabel, notSelected }) => {
      const html = detailHtml(SEED_GRAPH.pullup, {
        catalogueById: SEED_GRAPH,
        memory: { declaredTier: "beginner", loggedTier, skillTier },
      });
      expect(html).toMatch(new RegExp(`<option value="${selected}"\\s+selected>`));
      if (notSelected) {
        expect(html).not.toMatch(new RegExp(`<option value="${notSelected}"\\s+selected>`));
      }
      expect(html.match(/<li class="mine">.*?<\/li>/s)?.[0]).toContain(standardLabel);
      expect(html).not.toContain("data-effective-level");
    },
  );
});
