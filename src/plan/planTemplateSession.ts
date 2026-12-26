import { templateToStarter } from "../data/seed";
import type { HistoryEntry, SessionTemplate } from "../domain/program";
import type { Readiness } from "../domain/types";
import { isLegacyHistorySession } from "../progress/historyFilter";
import { planSession, type PlannedSession } from "../rules/planSession";
import { explicitBlockTarget } from "./blockTarget";
import type { AthleteState } from "./dayPreview";
import { withReachableGoal } from "./goalSlot";
import { familyOf } from "./ladderSteps";
import { findTemplate } from "./templates";

const NORMAL_MORNING: Readiness = { painJoints: [], sleepQuality: "good" };

function sessionOptions(template: SessionTemplate, athlete: AthleteState, history: readonly HistoryEntry[]) {
  return {
    focus: template.focus,
    history,
    deloadActive: athlete.deloadActive,
    jointHistory: athlete.jointHistory,
    equipment: athlete.equipment,
    excluded: athlete.excluded,
    planLevel: athlete.level,
  };
}

export function planTemplateSession(input: {
  template: SessionTemplate;
  athlete: AthleteState;
  avoid?: ReadonlySet<string>;
  readiness?: Readiness;
  history?: readonly HistoryEntry[];
}): PlannedSession {
  const { template, athlete, avoid, readiness = NORMAL_MORNING, history = athlete.history } = input;
  const goal = explicitBlockTarget(template);
  return planSession(readiness, templateToStarter(withReachableGoal(template, athlete)), athlete.memories, {
    ...sessionOptions(template, athlete, history),
    blockVariety: avoid ? { avoid, goalFamily: goal ? familyOf(goal) : undefined } : undefined,
  });
}

function forecastQueue(
  templates: readonly SessionTemplate[],
  athlete: AthleteState,
  avoid: ReadonlyMap<string, ReadonlySet<string>>,
  firstReadiness?: Readiness,
): PlannedSession[] {
  let history = athlete.history;
  return templates.map((template, index) => {
    const planned = planTemplateSession({
      template, athlete, history,
      readiness: index === 0 ? firstReadiness : undefined,
      avoid: template.block?.letter === "C" ? avoid.get(template.block.id) : undefined,
    });
    const assumedDone: HistoryEntry = {
      id: `preview-${index}`,
      completedAt: "",
      templateId: template.id,
      templateName: template.name,
      evaluation: "on_target",
      setCount: 0,
      exerciseIds: planned.work.map((item) => item.exerciseId),
    };
    history = [assumedDone, ...history];
    return planned;
  });
}

function collectForecastWork(
  templates: readonly SessionTemplate[],
  forecast: readonly PlannedSession[],
): Map<string, { siblings: Set<string>; focus: Set<string> }> {
  const blocks = new Map<string, { siblings: Set<string>; focus: Set<string> }>();
  templates.forEach((template, index) => {
    if (!template.block) {
      return;
    }
    const { id, letter } = template.block;
    const block = blocks.get(id) ?? { siblings: new Set<string>(), focus: new Set<string>() };
    const pinned = new Set(template.slots.filter((slot) => slot.pinned).map((slot) => slot.id));
    const exercises = letter === "C" ? block.focus : block.siblings;
    for (const item of forecast[index]!.work) {
      if (!pinned.has(item.slotId)) {
        exercises.add(item.exerciseId);
      }
    }
    blocks.set(id, block);
  });
  return blocks;
}

function mergeFinishedBlockSiblings(
  blocks: Map<string, { siblings: Set<string>; focus: Set<string> }>,
  history: readonly HistoryEntry[],
  forecastedTemplateIds: ReadonlySet<string>,
): void {
  const seen = new Set<string>();
  for (const entry of history) {
    if (forecastedTemplateIds.has(entry.templateId)) {
      continue;
    }
    const block = entry.block ?? findTemplate(entry.templateId)?.block;
    if (!block || block.letter === "C") {
      continue;
    }
    const row = blocks.get(block.id);
    if (!row) {
      continue;
    }
    const key = `${block.id}:${block.letter}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    for (const exerciseId of completedExercises(entry)) {
      row.siblings.add(exerciseId);
    }
  }
}

function completedExercises(entry: HistoryEntry): readonly string[] {
  return isLegacyHistorySession(entry)
    ? entry.exerciseIds
    : (entry.sets ?? []).filter((set) => set.completedReps > 0).map((set) => set.exerciseId);
}

/** Recheck the same rolling forecast shown to the athlete, including later siblings. */
export function planTemplateQueue(
  templates: readonly SessionTemplate[],
  athlete: AthleteState,
  firstReadiness?: Readiness,
): PlannedSession[] {
  const avoid = new Map<string, Set<string>>();
  const forecastedTemplateIds = new Set(templates.map((template) => template.id));
  for (;;) {
    const forecast = forecastQueue(templates, athlete, avoid, firstReadiness);
    const forecastWork = collectForecastWork(templates, forecast);
    mergeFinishedBlockSiblings(forecastWork, athlete.history, forecastedTemplateIds);
    let added = false;
    for (const [id, { siblings, focus }] of forecastWork) {
      const observed = avoid.get(id) ?? new Set<string>();
      if ([...focus].some((exercise) => siblings.has(exercise) && !observed.has(exercise))) {
        // Each rerun adds a new collision from the finite catalogue. A repeat
        // that survives (goal or no suitable alternative) cannot trigger a loop.
        for (const exercise of siblings) {
          observed.add(exercise);
        }
        avoid.set(id, observed);
        added = true;
      }
    }
    if (!added) {
      return forecast;
    }
  }
}
