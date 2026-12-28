import type { SessionTemplate } from "../domain/program";
import { SKILL_TIER_LABELS } from "../domain/skillTier";
import type { Exercise, ExerciseMemory, RuleId, RungProgress } from "../domain/types";
import { displayNameOf } from "../library/displayName";
import { isStalled, STALL_BELOW_FLOOR_SESSIONS } from "../rules/resolveSlot";
import { gateLeft } from "../rules/rungNotes";
import { plateauOf } from "../rules/rungPlateau";
import { doseCap } from "../rules/doseCaps";
import {
  effectiveSkillTier,
  hasRepsToGain,
  SESSIONS_AT_STANDARD_TO_ADVANCE,
  shouldAdvanceProgression,
} from "../rules/skillDose";

export { STALL_BELOW_FLOOR_SESSIONS };

export type ChainGraph = Record<string, Exercise>;

export type ChainNodePosition = "easier" | "current" | "harder";

export interface ChainNode {
  id: string;
  name: string;
  position: ChainNodePosition;
}

export type ChainStatusKind = "no_history" | "stall" | "advance" | "hold";

export interface ChainStatus {
  kind: ChainStatusKind;
  /** One human line built from memory and the last resolve signals. */
  reason: string;
}

/** Rule ids from the most recent planned session slot on this exercise. */
export interface LastResolveSignal {
  ruleIds: readonly RuleId[];
}

export interface ChainMap {
  rootId: string;
  label: string;
  nodes: ChainNode[];
  currentId: string;
  status: ChainStatus;
}

/**
 * Plan anchors always shown (walked to chain roots by listChainRootIds).
 * These ids need not themselves be progression roots.
 */
export const KEY_CHAIN_ANCHOR_IDS: readonly string[] = [
  "bodyweight_squat",
  "hip_hinge",
  "wall_handstand",
  "pullup",
  "hollow_hold",
];

const CHAIN_LABELS: Readonly<Record<string, string>> = {
  bodyweight_squat: "Squat",
  hip_hinge: "Hinge",
  elevated_pike: "Handstand",
  pullup_dead_hang: "Pull",
  dead_bug: "Core",
};

/**
 * Exercise ids from the easiest start of the primary chain through the hardest,
 * following easierId back to the root and harderId forward from it.
 * Returns [] when `anchorId` is not in the graph.
 */
export function buildChainIds(
  anchorId: string,
  graph: ChainGraph,
): string[] {
  if (!graph[anchorId]) {
    return [];
  }
  const rootId = walkToRootId(anchorId, graph);
  return walkHarderFrom(rootId, graph);
}

function walkToRootId(anchorId: string, graph: ChainGraph): string {
  const seen = new Set<string>([anchorId]);
  let cursorId = anchorId;
  for (;;) {
    const easierId = graph[cursorId]?.easierId;
    if (!easierId || !graph[easierId] || seen.has(easierId)) {
      return cursorId;
    }
    seen.add(easierId);
    cursorId = easierId;
  }
}

function walkHarderFrom(rootId: string, graph: ChainGraph): string[] {
  const ids = [rootId];
  const seen = new Set<string>(ids);
  let harderId = graph[rootId]?.harderId;
  while (harderId && graph[harderId] && !seen.has(harderId)) {
    ids.push(harderId);
    seen.add(harderId);
    harderId = graph[harderId].harderId;
  }
  return ids;
}

/**
 * Unique primary-chain roots for the given template targets plus key seed roots.
 * Order follows first appearance; chains that share a root appear once.
 */
export function listChainRootIds(
  templates: readonly SessionTemplate[],
  keyRootIds: readonly string[],
  graph: ChainGraph,
): string[] {
  const targetIds = templates.flatMap((template) => template.targetExerciseIds);
  const rootIds: string[] = [];
  for (const anchorId of [...targetIds, ...keyRootIds]) {
    const chainIds = buildChainIds(anchorId, graph);
    const rootId = chainIds[0];
    if (rootId && !rootIds.includes(rootId)) {
      rootIds.push(rootId);
    }
  }
  return rootIds;
}

/**
 * Chain nodes tagged easier / current / harder relative to `currentId`.
 * Throws if `currentId` is not part of `chainIds`.
 */
export function buildChainNodes(
  chainIds: readonly string[],
  currentId: string,
  graph: ChainGraph,
): ChainNode[] {
  const currentIndex = chainIds.indexOf(currentId);
  if (currentIndex < 0) {
    throw new Error(
      `Current exercise "${currentId}" is not on chain [${chainIds.join(", ")}]`,
    );
  }
  return chainIds.map((id, index) => ({
    id,
    name: graph[id]?.name ?? id,
    position: positionRelativeTo(index, currentIndex),
  }));
}

function positionRelativeTo(index: number, currentIndex: number): ChainNodePosition {
  if (index === currentIndex) {
    return "current";
  }
  return index < currentIndex ? "easier" : "harder";
}

/**
 * Logged session evidence only (reps, logged tier, session counters).
 * Declared Library tier alone does not count — otherwise the current rung
 * jumps to an untrained harder step (#374).
 */
export function hasLoggedTrainingSignal(
  memory: ExerciseMemory | undefined,
): boolean {
  if (!memory) {
    return false;
  }
  return (
    memory.bestReps !== undefined ||
    memory.loggedTier !== undefined ||
    memory.sessionsAtStandard > 0 ||
    memory.sessionsBelowFloor > 0
  );
}

/** True when memory holds any logged or declared signal for the exercise. */
export function hasTrainingSignal(memory: ExerciseMemory | undefined): boolean {
  return (
    hasLoggedTrainingSignal(memory) || memory?.declaredTier !== undefined
  );
}

/**
 * Where the athlete sits on the chain: the first plan-slot exercise found on it
 * (plan order), or any harder node they have already logged, whichever is
 * further along. Falls back to the root. Declared-only nodes do not advance.
 */
export function pickCurrentId(
  chainIds: readonly string[],
  planExerciseIds: readonly string[],
  memories: Record<string, ExerciseMemory>,
): string {
  let currentIndex = planStartIndexOnChain(chainIds, planExerciseIds);
  for (let index = currentIndex + 1; index < chainIds.length; index += 1) {
    const id = chainIds[index];
    if (id && hasLoggedTrainingSignal(memories[id])) {
      currentIndex = index;
    }
  }
  const currentId = chainIds[currentIndex];
  if (!currentId) {
    throw new Error("Cannot pick a current exercise on an empty chain");
  }
  return currentId;
}

function planStartIndexOnChain(
  chainIds: readonly string[],
  planExerciseIds: readonly string[],
): number {
  const startId = planExerciseIds.find((id) => chainIds.includes(id));
  if (!startId) {
    return 0;
  }
  return chainIds.indexOf(startId);
}

/**
 * Memory-based stall / advance / hold verdict, mirroring resolver thresholds.
 * Light days come from morning readiness, so they appear only via `lastResolve`.
 */
export function inferChainStatus(
  exercise: Exercise,
  memory: ExerciseMemory | undefined,
  graph: ChainGraph,
  lastResolve?: LastResolveSignal,
): ChainStatus {
  const base = inferMemoryStatus(exercise, memory, graph);
  const lightDayNote = lightDaySuffix(lastResolve);
  return { kind: base.kind, reason: `${base.reason}${lightDayNote}` };
}

function inferMemoryStatus(
  exercise: Exercise,
  memory: ExerciseMemory | undefined,
  graph: ChainGraph,
): ChainStatus {
  if (!memory || !hasTrainingSignal(memory)) {
    return {
      kind: "no_history",
      reason: "No history yet. Log a session or set your level in Library.",
    };
  }
  if (isStalled(memory)) {
    return stallStatus(exercise, memory, graph);
  }
  if (shouldAdvanceProgression(exercise, memory)) {
    return hasRepsToGain(exercise, memory)
      ? buildUpStatus(exercise, memory, graph)
      : advanceStatus(exercise, graph);
  }
  return memory.rung ? guardedHoldStatus(exercise, memory, memory.rung) : holdStatus(memory);
}

function stallStatus(
  exercise: Exercise,
  memory: ExerciseMemory,
  graph: ChainGraph,
): ChainStatus {
  const easierName = exercise.easierId ? displayNameOf(exercise.easierId, graph) : undefined;
  const action = easierName
    ? `Aurora may step you back to ${easierName}.`
    : "There is no easier step on this path.";
  return {
    kind: "stall",
    reason: memory.rung
      ? `Too hard for now. ${action}`
      : `${memory.sessionsBelowFloor} sessions in a row below the minimum. ${action}`,
  };
}

/** The results are there, but the planner waits for two sessions in a row at the cap (#462, #464). */
function buildUpStatus(exercise: Exercise, memory: ExerciseMemory, graph: ChainGraph): ChainStatus {
  const cap = doseCap(exercise, effectiveSkillTier(memory, exercise));
  return {
    kind: "hold",
    reason: `${cap} reps in every set, two sessions in a row, to move up to ${harderNameOf(exercise, graph)}`,
  };
}

function harderNameOf(exercise: Exercise, graph: ChainGraph): string {
  return exercise.harderId ? displayNameOf(exercise.harderId, graph) : "next level";
}

function advanceStatus(exercise: Exercise, graph: ChainGraph): ChainStatus {
  return {
    kind: "advance",
    reason: `Target reps met. Ready to move up to ${harderNameOf(exercise, graph)}.`,
  };
}

function holdStatus(memory: ExerciseMemory): ChainStatus {
  const tier = memory.skillTier ?? memory.declaredTier;
  const tierNote = tier ? `${SKILL_TIER_LABELS[tier]} level · ` : "";
  const done = Math.min(memory.sessionsAtStandard, SESSIONS_AT_STANDARD_TO_ADVANCE);
  return {
    kind: "hold",
    reason: `${tierNote}${done} of ${SESSIONS_AT_STANDARD_TO_ADVANCE} sessions at target reps to move up`,
  };
}

/** A guarded step (#447): what is still missing, or that progress has stopped. */
function guardedHoldStatus(exercise: Exercise, memory: ExerciseMemory, rung: RungProgress): ChainStatus {
  const level = `${SKILL_TIER_LABELS[rung.level]} level`;
  if (plateauOf(exercise, memory) !== undefined) {
    return { kind: "hold", reason: `${level} · no progress for some weeks` };
  }
  const left = gateLeft(rung);
  return { kind: "hold", reason: left ? `${level} · ${left} to move up` : `${level} · nothing harder on this path` };
}

function lightDaySuffix(lastResolve: LastResolveSignal | undefined): string {
  if (lastResolve?.ruleIds.includes("light_day")) {
    return " · last session was a light day";
  }
  return "";
}

/** Display label for a chain, falling back to the root exercise name. */
function chainLabelFor(rootId: string, graph: ChainGraph): string {
  return CHAIN_LABELS[rootId] ?? graph[rootId]?.name ?? rootId;
}

/** Assemble one chain map for the Progress view. */
export function buildChainMap(
  rootId: string,
  planExerciseIds: readonly string[],
  memories: Record<string, ExerciseMemory>,
  graph: ChainGraph,
  lastResolveFor: (exerciseId: string) => LastResolveSignal | undefined,
): ChainMap {
  const chainIds = buildChainIds(rootId, graph);
  const currentId = pickCurrentId(chainIds, planExerciseIds, memories);
  const exercise = graph[currentId];
  if (!exercise) {
    throw new Error(`Exercise "${currentId}" missing from graph`);
  }
  return {
    rootId,
    label: chainLabelFor(rootId, graph),
    nodes: buildChainNodes(chainIds, currentId, graph),
    currentId,
    status: inferChainStatus(
      exercise,
      memories[currentId],
      graph,
      lastResolveFor(currentId),
    ),
  };
}
