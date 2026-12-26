import { describe, expect, it } from "vitest";
import { escapeHtml } from "../../src/library/present";
import type { PlannedSession, PlannedWorkItem } from "../../src/rules/planSession";
import type { WarmupStep } from "../../src/rules/warmupPlan";
import { createEmptyLog } from "../../src/session/setLog";
import { INITIAL_PULSE } from "../../src/ui/pulseState";
import { shellHtml } from "../../src/ui/sessionChalk";
import type { ViewState } from "../../src/ui/sessionTypes";

const PULLUP_EXTRAS = [
  "Easy, submaximal: 2+ reps in reserve",
  "2 easy sets at ≤50% of your max reps",
  "Rest 20 s between",
];

const PULLUP_FORM_CUES = ["Chest to bar path", "No kip for strength sets", "Full hang between reps"];

function workItem(): PlannedWorkItem {
  return {
    slotId: "a",
    label: "Push",
    exerciseId: "hf_2",
    exerciseName: "Push-up",
    dose: { sets: 3, reps: 8, addedLoadKg: 0 },
    restSeconds: 90,
    ruleIds: [],
    reason: "test",
    cues: [],
  };
}

function step(partial: Partial<WarmupStep> & Pick<WarmupStep, "stationId" | "name">): WarmupStep {
  return {
    exerciseId: partial.exerciseId ?? partial.stationId,
    region: "pull",
    holdSeconds: 60,
    gapSecondsAfter: 10,
    cues: [],
    extraCues: [],
    ...partial,
  };
}

function planned(warmup: WarmupStep[], cooldown?: WarmupStep[]): PlannedSession {
  return {
    programId: "test",
    sessionLabel: "Test",
    readiness: "good",
    warmup,
    cooldown,
    work: [workItem()],
    lightDay: false,
    deload: false,
  };
}

function view(partial: Partial<ViewState>): ViewState {
  return {
    phase: "warmup",
    warmupIndex: 0,
    workIndex: 0,
    cooldownIndex: 0,
    cooldownLeadIn: false,
    setIndex: 1,
    log: createEmptyLog(),
    workState: null,
    restLeft: 0,
    holdLeft: 0,
    holdLiveSeconds: 0,
    holdClockStopped: false,
    holdPaused: false,
    stationPaused: false,
    sideSwitchLeft: 0,
    pulse: { ...INITIAL_PULSE },
    bpm: null,
    pulseStatus: null,
    startedAtMs: 0,
    plannedTotalSeconds: 1800,
    addWeightKg: 0,
    ...partial,
  };
}

function slice(html: string, open: string, close: string): string {
  const start = html.indexOf(open);
  expect(start).toBeGreaterThan(-1);
  const end = html.indexOf(close, start + open.length);
  return html.slice(start, end === -1 ? undefined : end);
}

function stationHero(html: string): string {
  return slice(html, '<section class="session-hero"', "</section>");
}

function stationAttention(html: string): string {
  return slice(html, '<div class="session-attention"', "</div>");
}

function pullupSetsStep(): WarmupStep {
  return step({
    stationId: "pullup_ramp_sets",
    exerciseId: "pullup",
    name: "Pull-up",
    cues: [...PULLUP_FORM_CUES],
    extraCues: [...PULLUP_EXTRAS],
  });
}

describe("station dose recommendations beside the timer", () => {
  it("shows pull-up ramp extras under the hold / reps-for note", () => {
    const session = planned([pullupSetsStep()]);
    const html = shellHtml(session, view({ phase: "warmup", warmupIndex: 0 }));
    const hero = stationHero(html);
    const doseNote = hero.indexOf("data-station-effort");
    expect(doseNote).toBeGreaterThan(-1);
    for (const extra of PULLUP_EXTRAS) {
      const at = hero.indexOf(escapeHtml(extra));
      expect(at, extra).toBeGreaterThan(doseNote);
    }
    expect(hero).toContain("reps for");
    expect(hero).toContain("Keep repping at a steady pace until the time is up");
  });

  it("keeps Library form cues in Pay attention to and does not repeat extras there", () => {
    const session = planned([pullupSetsStep()]);
    const html = shellHtml(session, view({ phase: "warmup", warmupIndex: 0 }));
    const attention = stationAttention(html);
    for (const cue of PULLUP_FORM_CUES) {
      expect(attention).toContain(cue);
    }
    for (const extra of PULLUP_EXTRAS) {
      expect(attention, extra).not.toContain(escapeHtml(extra));
    }
  });

  it("keeps the current timer labels when a station has no extras", () => {
    const session = planned([
      step({
        stationId: "ntc_jumping_jacks",
        name: "Jumping jacks",
        region: "general",
        holdSeconds: 40,
        cues: ["Soft landings", "Arms meet overhead", "Steady rhythm"],
      }),
    ]);
    const html = shellHtml(session, view({ phase: "warmup", warmupIndex: 0 }));
    const hero = stationHero(html);
    expect(hero).toContain("reps for");
    expect(hero).toContain("Keep repping at a steady pace until the time is up");
    expect(hero).not.toContain("data-station-dose-recs");
    expect(stationAttention(html)).toContain("Soft landings");
  });

  it("shows cool-down extras under the timer the same way", () => {
    const extra = "Arms long to stretch the lats; two 30 s holds";
    const session = planned(
      [step({ stationId: "ntc_jumping_jacks", name: "Jumping jacks" })],
      [
        step({
          stationId: "fedb_childs_pose_cooldown",
          exerciseId: "fedb_childs_pose",
          name: "Child's Pose",
          region: "pull",
          cues: ["Sit the hips back onto the heels"],
          extraCues: [extra],
        }),
      ],
    );
    const html = shellHtml(
      session,
      view({ phase: "cooldown", warmupIndex: session.warmup.length, cooldownIndex: 0 }),
    );
    const hero = stationHero(html);
    expect(hero.indexOf(escapeHtml(extra))).toBeGreaterThan(hero.indexOf("data-station-effort"));
    const attention = html.includes("data-attention") ? stationAttention(html) : "";
    expect(attention).toContain("Sit the hips back onto the heels");
    expect(attention).not.toContain(escapeHtml(extra));
  });
});
