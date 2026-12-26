import { loadAthleteState } from "./athleteState";
import { EXERCISE_GRAPH } from "../data/exerciseGraph";
import { SKILL_TIER_BLURBS, SKILL_TIERS, SKILL_TIER_LABELS } from "../domain/skillTier";
import type { Pattern } from "../domain/types";
import { escapeHtml } from "../library/present";
import { loadPlanLevel, type PlanLevel } from "../plan/planLevel";
import { listResolvedTemplates } from "../plan/templates";
import {
  buildCurrentReadiness,
  type CurrentReadinessRow,
} from "../progress/currentReadiness";
import type { HistoryFilter } from "../progress/historyFeed";
import {
  buildLevelProfile,
  type PatternProfileRow,
} from "../progress/levelProfile";
import { isPattern, patternLabel } from "../progress/patternLabels";
import { localDayKey, withProfileDayDeltas } from "../progress/profileDayDelta";
import {
  buildWeakLinkBoard,
  type WeakLinkCard,
} from "../progress/weakLinkBoard";
import { loadHistory, loadMemories } from "../session/history";
import type { AppTab } from "./shell";

export interface ProgressViewOptions {
  onJumpTab?: (tab: AppTab) => void;
  onOpenHistory?: (filter: HistoryFilter) => void;
}

export function renderProgressView(
  root: HTMLElement,
  options: ProgressViewOptions = {},
): void {
  const memories = loadMemories();
  const history = loadHistory();
  const graph = EXERCISE_GRAPH;
  const templates = listResolvedTemplates();
  const planLevel = loadPlanLevel();
  const profileInput = { graph, memories, history, dayKeyOf: localDayKey };
  const profileRows = withProfileDayDeltas(
    buildLevelProfile(profileInput).rows,
    profileInput,
  );
  const weak = buildWeakLinkBoard({ graph, memories, planLevel });
  const readiness = buildCurrentReadiness({ templates, graph, memories, limits: loadAthleteState() });

  root.innerHTML = `
    <main class="shell progress-shell">
      <p class="eyebrow">Progress</p>
      <h1>Where you stand</h1>
      ${normsNoteHtml()}
      ${profileSection(profileRows)}
      ${weakSection(weak.cards, planLevel)}
      ${readinessSection(readiness.rows)}
      ${tierLegendHtml()}
      <p class="hint">Tap a row to open History for that thread.</p>
    </main>
  `;

  wireTabJumps(root, options.onJumpTab);
  wireHistoryFilters(root, options.onOpenHistory);
}

function wireTabJumps(
  root: HTMLElement,
  onJumpTab: ProgressViewOptions["onJumpTab"],
): void {
  root.querySelectorAll<HTMLButtonElement>("[data-tab-jump]").forEach((button) => {
    button.addEventListener("click", () => {
      const tab = button.dataset.tabJump as AppTab | undefined;
      if (tab) {
        onJumpTab?.(tab);
      }
    });
  });
}

function wireHistoryFilters(
  root: HTMLElement,
  onOpenHistory: ProgressViewOptions["onOpenHistory"],
): void {
  root.querySelectorAll<HTMLElement>("[data-history-kind]").forEach((el) => {
    el.addEventListener("click", () => {
      if (!onOpenHistory) {
        return;
      }
      onOpenHistory(historyFilterFromElement(el));
    });
  });
}

function historyFilterFromElement(el: HTMLElement): HistoryFilter {
  const kind = el.dataset.historyKind;
  if (kind === "exercise") {
    const exerciseId = el.dataset.historyExercise;
    assertNonEmpty(exerciseId, "data-history-exercise");
    return { kind: "exercise", exerciseId };
  }
  if (kind === "pattern") {
    const pattern = requirePattern(el.dataset.historyPattern);
    const exerciseIds = (el.dataset.historyIds ?? "")
      .split(",")
      .filter((id) => id.length > 0);
    return { kind: "pattern", pattern, exerciseIds };
  }
  throw new Error(`Unknown data-history-kind: ${kind}`);
}

function requirePattern(value: string | undefined): Pattern {
  assertNonEmpty(value, "data-history-pattern");
  if (!isPattern(value)) {
    throw new Error(`Unknown pattern on history drill-in: ${value}`);
  }
  return value;
}

function assertNonEmpty(
  value: string | undefined,
  label: string,
): asserts value is string {
  if (!value) {
    throw new Error(`Missing ${label} on history drill-in control`);
  }
}

/** Endura population used for bodyweight bars (#271). */
function normsNoteHtml(): string {
  return `<p class="hint progress-norms" data-progress-norms>Rep and hold bars use Endura bodyweight norms for men aged 20–29 — the same reference for everyone for now.</p>`;
}

/** Plain-language Novice → Elite (#271). */
function tierLegendHtml(): string {
  const items = SKILL_TIERS.map(
    (tier) =>
      `<li><span class="tier-legend-name">${escapeHtml(SKILL_TIER_LABELS[tier])}</span> <span class="hint">${escapeHtml(SKILL_TIER_BLURBS[tier])}</span></li>`,
  ).join("");
  return `
    <section class="progress-card progress-tier-legend" data-tier-legend>
      <p class="eyebrow">Tiers</p>
      <h2 class="chain-title">What each level means</h2>
      <ul class="tier-legend-list">${items}</ul>
    </section>
  `;
}

function profileSection(rows: readonly PatternProfileRow[]): string {
  if (rows.length === 0) {
    return emptyProgressCard({
      eyebrow: "Level profile",
      title: "No trained patterns yet",
      hint: "Log sets in a session. Patterns appear here with their own tier.",
      actions: `
        <button type="button" class="cta" data-tab-jump="library">Open Library</button>
        <button type="button" data-tab-jump="today">Open Today</button>
      `,
    });
  }

  const list = rows.map(profileRowHtml).join("");
  return `
    <section class="progress-card">
      <p class="eyebrow">Level profile</p>
      <h2 class="chain-title">By pattern</h2>
      <p class="tagline">Current ladder tips, fading like Body when you stop</p>
      <div class="profile-list">${list}</div>
    </section>
  `;
}

function profileRowHtml(row: PatternProfileRow): string {
  const label = `${patternLabel(row.pattern)} · ${formatProfilePercent(row)}`;
  const ids = escapeHtml(row.exerciseIds.join(","));
  return `
    <button type="button" class="profile-row" data-history-kind="pattern" data-history-pattern="${escapeHtml(row.pattern)}" data-history-ids="${ids}">
      <span class="profile-row-text">${escapeHtml(label)}</span>
      ${continuumBarHtml(row.continuumPercent, true)}
    </button>
  `;
}

/** `Beginner 58(+2)%` when continuum day-delta is set; otherwise `Beginner 58%`. */
export function formatProfilePercent(
  row: Pick<PatternProfileRow, "tierLabel" | "withinPercent" | "deltaPercent">,
): string {
  const base = `${row.tierLabel} ${row.withinPercent}`;
  const delta = row.deltaPercent;
  if (delta === undefined || delta === 0) {
    return `${base}%`;
  }
  const signed = delta > 0 ? `+${delta}` : String(delta);
  return `${base}(${signed})%`;
}

function weakSection(
  cards: readonly WeakLinkCard[],
  planLevel: PlanLevel,
): string {
  if (cards.length === 0) {
    return emptyProgressCard({
      eyebrow: "Weak-links",
      title: "Nothing lagging yet",
      hint: weakEmptyHint(planLevel),
    });
  }

  const list = cards.map(weakRowHtml).join("");
  return `
    <section class="progress-card">
      <p class="eyebrow">Weak-links</p>
      <h2 class="chain-title">Areas for improvement</h2>
      <div class="weak-list">${list}</div>
    </section>
  `;
}

function weakEmptyHint(planLevel: PlanLevel): string {
  if (planLevel === "auto") {
    return "When some moves sit below your level average, they show here.";
  }
  return `When some moves sit below your ${SKILL_TIER_LABELS[planLevel]} bar, they show here.`;
}

function weakRowHtml(card: WeakLinkCard): string {
  return `
    <button type="button" class="weak-row" data-history-kind="exercise" data-history-exercise="${escapeHtml(card.exerciseId)}">
      <span class="weak-row-title">${escapeHtml(card.exerciseName)}</span>
      <span class="hint">${escapeHtml(card.reason)}</span>
    </button>
  `;
}

function readinessSection(rows: readonly CurrentReadinessRow[]): string {
  if (rows.length === 0) {
    return emptyProgressCard({
      eyebrow: "Current readiness",
      title: "No current goals",
      hint: "Set a target on Plan, or train until a next-level dose appears.",
      actions: `
        <button type="button" class="cta" data-tab-jump="plan">Open Plan</button>
      `,
    });
  }

  const list = rows.map(readyRowHtml).join("");
  return `
    <section class="progress-card">
      <p class="eyebrow">Current readiness</p>
      <h2 class="chain-title">What to clear next</h2>
      <div class="ready-list">${list}</div>
    </section>
  `;
}

function readyRowHtml(row: CurrentReadinessRow): string {
  return `
    <button type="button" class="ready-row" data-history-kind="exercise" data-history-exercise="${escapeHtml(row.currentExerciseId)}">
      <span class="ready-row-title">${escapeHtml(row.goalName)} <span class="chip">${row.kind}</span></span>
      <span class="dose">${escapeHtml(doseLine(row))}</span>
      ${continuumBarHtml(row.dosePercent, false)}
      <span class="hint">${escapeHtml(row.criterion)}</span>
    </button>
  `;
}

function doseLine(row: CurrentReadinessRow): string {
  if (row.bestReps === null || row.doseBar === null) {
    return row.currentExerciseName;
  }
  return `${row.currentExerciseName} · ${row.bestReps} / ${row.doseBar}`;
}

function continuumBarHtml(percent: number, showEnds: boolean): string {
  const ends = showEnds
    ? `<span class="continuum-ends"><span>N</span><span>E</span></span>`
    : "";
  return `
    <span class="continuum" aria-hidden="true">
      <span class="continuum-track">
        <span class="continuum-fill" style="width:${percent}%"></span>
      </span>
      ${ends}
    </span>
  `;
}

function emptyProgressCard(input: {
  eyebrow: string;
  title: string;
  hint: string;
  actions?: string;
}): string {
  const actions = input.actions
    ? `<div class="row wrap progress-empty-actions">${input.actions}</div>`
    : "";
  return `
    <section class="progress-card">
      <p class="eyebrow">${input.eyebrow}</p>
      <h2 class="chain-title">${input.title}</h2>
      <p class="hint">${input.hint}</p>
      ${actions}
    </section>
  `;
}

