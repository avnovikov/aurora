import type { EquipmentId, GearNeeds, JointHistoryEntry } from "../domain/program";
import type {
  Dose,
  Exercise,
  ExerciseMemory,
  LastSession,
  ResolveInput,
  ResolveResult,
  RuleId,
  SkillTier,
  WeakLink,
} from "../domain/types";
import { isFurtherOnPath } from "../data/goalPaths";
import { tierIndex } from "../domain/skillTier";
import { hasLoggedTrainingSignal, hasTrainingSignal } from "../progress/chainMap";
import { emptyMemory } from "../progress/levelEvidence";
import { loadsSoreJoint, suitsSoreJoints } from "../safety/soreJoints";
import { byClosestReplacement, isUsableByAthlete } from "../safety/suitableExercise";
import { isGuarded } from "../data/guardedRungs";
import { lastSessionNote } from "./lastSessionDose";
import { applyLightDayDose, isLightDay } from "./lightDay";
import {
  applySkillDoseForContext,
  stepContextFromResolve,
} from "./easierStepDose";
import {
  applySkillDose,
  hasRepsToGain,
  shouldAdvanceProgression,
} from "./skillDose";

/** Below-floor sessions in a row before stall regression. */
export const STALL_BELOW_FLOOR_SESSIONS = 2;

function athleteFilters(input: ResolveInput): {
  equipment: readonly EquipmentId[] | undefined;
  excluded: readonly string[];
  jointHistory: readonly JointHistoryEntry[];
} {
  return {
    equipment: input.equipment,
    excluded: input.excluded ?? [],
    jointHistory: input.jointHistory ?? [],
  };
}

/** Gear / exclusion / joint gate for a candidate the resolver is about to pick; never one a sore joint rules out (#446). */
function canSelect(exercise: Exercise, input: ResolveInput): boolean {
  if (!suitsSoreJoints(exercise, input.readiness.painJoints)) {
    return false;
  }
  const { equipment, excluded, jointHistory } = athleteFilters(input);
  // No equipment list → keep legacy behaviour (unit tests without a profile).
  if (equipment === undefined) {
    return !excluded.includes(exercise.id);
  }
  return isUsableByAthlete(exercise as Exercise & GearNeeds, jointHistory, equipment, excluded);
}

function levelOf(exercise: Exercise & { difficulty?: SkillTier }): number {
  return tierIndex(exercise.difficulty ?? "beginner");
}

/** Whether the candidate mainly trains a muscle the original trains, so the swap keeps the slot's purpose. */
function keepsPurpose(candidate: Exercise, original: Exercise): boolean {
  const trained = new Set(original.muscles.map(({ group }) => group));
  return candidate.muscles.some(({ role, group }) => role === "primary" && trained.has(group));
}

/** Same pattern and purpose, not elite, never harder, and not already given today. */
function mayReplaceForPain(candidate: Exercise & { difficulty?: SkillTier }, { exercise, usedToday }: ResolveInput): boolean {
  const hasSamePurpose = candidate.pattern === exercise.pattern && keepsPurpose(candidate, exercise);
  const isHarder = levelOf(candidate) > levelOf(exercise) || isFurtherOnPath(candidate.id, exercise.id);
  const isTaken = candidate.id === exercise.id || usedToday?.has(candidate.id) === true;
  return hasSamePurpose && !isHarder && !isTaken && candidate.difficulty !== "elite";
}

/**
 * The closest move of the same pattern and purpose that spares the sore joint.
 * Undefined when nothing suits (#446).
 */
function painReplacement(input: ResolveInput): Exercise | undefined {
  const pool = input.painSwapPool ?? Object.values(input.graph);
  return pool
    .filter((candidate) => mayReplaceForPain(candidate, input) && canSelect(candidate, input))
    .sort(byClosestReplacement(input.exercise))[0];
}

function leftOutForPain({ exercise, dose }: ResolveInput): ResolveResult {
  const reason = "Pain on loaded joint; nothing suitable to swap to";
  return { ...result(exercise.id, { ...dose }, ["pain"], reason), leftOut: true };
}

/** Null when nothing is sore on this move. Otherwise the swap, dosed as itself, or the move left out. */
function resolvePain(input: ResolveInput): ResolveResult | null {
  const { exercise, readiness } = input;
  if (!loadsSoreJoint(exercise, readiness.painJoints)) {
    return null;
  }
  const swap = painReplacement(input);
  if (!swap) {
    return leftOutForPain(input);
  }
  const modifiers = applyReadinessDose({ ...input.dose }, input);
  const memory = input.memories?.[swap.id] ?? emptyMemory(swap.id);
  const skilled = applySkillDoseForContext(
    modifiers.dose,
    swap,
    memory,
    stepContextFromResolve({ ...input, exercise: swap, memory }),
    { isEasyDay: holdsProgression(modifiers) },
  );
  return result(
    swap.id,
    skilled.dose,
    ["pain", ...modifiers.ruleIds],
    `Pain on loaded joint; swapped to ${swap.name}`,
  );
}

function pickWeakLink(
  exerciseId: string,
  weakLinks: WeakLink[],
  lastFailRegion: ResolveInput["lastFailRegion"],
): WeakLink | undefined {
  const forExercise = weakLinks.filter((w) => w.exerciseId === exerciseId);
  if (forExercise.length === 0) {
    return undefined;
  }
  if (lastFailRegion) {
    const match = forExercise.find((w) => w.region === lastFailRegion);
    if (match) {
      return match;
    }
  }
  return forExercise.find((w) => w.region === "");
}

function result(
  exerciseId: string,
  dose: Dose,
  ruleIds: RuleId[],
  reason: string,
  insertedWeakLinkExerciseId?: string,
): ResolveResult {
  return { exerciseId, dose, ruleIds, reason, insertedWeakLinkExerciseId };
}

/** " · last time 10 / 8 / 9" when the target comes from that session (#459). */
function basisNote(basedOn: LastSession | undefined): string {
  return basedOn ? ` · ${lastSessionNote(basedOn)}` : "";
}

/** Too hard for now, or new while this move still has reps to gain. One the athlete already trains stays (#459). */
function mustWait(memory: ExerciseMemory, exercise: Exercise, harderMemory: ExerciseMemory): boolean {
  if (harderMemory.rung?.steppedBack) {
    return true;
  }
  return !hasLoggedTrainingSignal(harderMemory) && hasRepsToGain(exercise, memory);
}

function tryAdvance(
  exercise: Exercise,
  dose: Dose,
  input: ResolveInput,
  ruleIds: RuleId[],
): ResolveResult | null {
  if (!shouldAdvanceProgression(exercise, input.memory)) {
    return null;
  }
  const harder = exercise.harderId ? input.graph[exercise.harderId] : undefined;
  if (!harder) {
    return null;
  }
  // Filter before selection: never advance into a move the athlete cannot do (#285).
  if (!canSelect(harder, input)) {
    return null;
  }
  const harderMemory = input.memories?.[harder.id] ?? emptyMemory(harder.id);
  if (mustWait(input.memory, exercise, harderMemory)) {
    return null;
  }
  // First exposure: soft min(3) seed. Otherwise keep the day dose and apply
  // the harder move's own tier / proven best (#342).
  const seed = hasTrainingSignal(harderMemory)
    ? dose
    : { ...dose, reps: Math.min(dose.reps, 3) };
  const dosed = applySkillDose(seed, harder, harderMemory, { provenBestFloor: !isGuarded(harder.id) });
  return result(
    harder.id,
    dosed.dose,
    [...ruleIds, "advance"],
    `Advanced to ${harder.name} (skill / standard met)${basisNote(dosed.basedOn)}`,
  );
}

/** Too hard for now. On a guarded step the dose goes down first, then the step (#447). */
export function isStalled(memory: ExerciseMemory): boolean {
  return memory.rung ? memory.rung.steppedBack !== undefined : memory.sessionsBelowFloor >= STALL_BELOW_FLOOR_SESSIONS;
}

function tryStall(
  exercise: Exercise,
  dose: Dose,
  input: ResolveInput,
  ruleIds: RuleId[],
): ResolveResult | null {
  if (!isStalled(input.memory)) {
    return null;
  }
  const weak = pickWeakLink(
    exercise.id,
    input.weakLinks,
    input.lastFailRegion,
  );
  if (weak && input.memory.weakLinkSessionsRemaining <= 0) {
    return result(
      exercise.id,
      { ...dose, sets: Math.max(1, dose.sets - 1) },
      [...ruleIds, "stall_weak_link"],
      "Stall; insert weak-link accessory",
      weak.componentExerciseId,
    );
  }
  if (!exercise.easierId) {
    return null;
  }
  const easier = input.graph[exercise.easierId];
  if (!easier || !canSelect(easier, input)) {
    return null;
  }
  return result(
    easier.id,
    dose,
    [...ruleIds, "stall_regress"],
    `Regressed to ${easier.name} after stall`,
  );
}

interface DoseModifiers {
  dose: Dose;
  /** Readiness (sleep, HR, wiped) called for a lighter day. */
  light: boolean;
  /** Manual deload week is active. */
  deload: boolean;
  /** Rule ids contributed by readiness / deload. */
  ruleIds: RuleId[];
}

/** Light-day signals and manual deload share one dose cut; it is applied once. */
function applyReadinessDose(dose: Dose, input: ResolveInput): DoseModifiers {
  const light = isLightDay(input.readiness);
  const deload = input.deloadActive === true;
  const ruleIds: RuleId[] = [];
  if (light) {
    ruleIds.push("light_day");
  }
  if (deload) {
    ruleIds.push("deload");
  }
  if (!light && !deload) {
    return { dose, light, deload, ruleIds };
  }
  return { dose: applyLightDayDose(dose), light, deload, ruleIds };
}

/** Light days and deload weeks hold the exercise: no advance, no stall move. */
function holdsProgression(modifiers: DoseModifiers): boolean {
  return modifiers.light || modifiers.deload;
}

function describeHold(modifiers: DoseModifiers, tierNote: string): string {
  if (modifiers.deload) {
    return "Deload week: hold exercise with light-day dose, no advance";
  }
  if (modifiers.light) {
    return "Hold exercise with light-day dose";
  }
  return `Hold prescription${tierNote}`;
}

function describePinned(modifiers: DoseModifiers): string {
  if (modifiers.deload) {
    return "Pinned exercise; deload dose only";
  }
  if (modifiers.light) {
    return "Pinned exercise; light-day dose only";
  }
  return "Pinned exercise; dose unchanged";
}

function applyUnpinnedResolution(
  input: ResolveInput,
  modifiers: DoseModifiers,
  ruleIds: RuleId[],
): ResolveResult {
  const skilled = applySkillDoseForContext(
    modifiers.dose,
    input.exercise,
    input.memory,
    stepContextFromResolve(input),
    { isEasyDay: holdsProgression(modifiers) },
  );
  const nextDose = skilled.dose;
  if (skilled.applied) {
    ruleIds.push("skill_dose");
  }
  if (!holdsProgression(modifiers)) {
    const advanced = tryAdvance(input.exercise, nextDose, input, ruleIds);
    if (advanced) {
      return advanced;
    }
    const stalled = tryStall(input.exercise, nextDose, input, ruleIds);
    if (stalled) {
      return stalled;
    }
  }
  const tierNote = skilled.applied ? ` · ${skilled.tier} dose` : "";
  const basis = basisNote(skilled.basedOn) || tierNote;
  return result(
    input.exercise.id,
    nextDose,
    [...ruleIds, "hold"],
    describeHold(modifiers, basis),
  );
}

/**
 * Resolves one slot: pain → pin → light day / deload → skill dose → advance → stall → hold.
 * Advance / pain / stall only select moves the athlete can do when equipment is set (#285),
 * and never one that loads a sore joint or whose load is unknown (#446).
 * Pure; no DOM or Bluetooth.
 */
export function resolveSlot(input: ResolveInput): ResolveResult {
  const ruleIds: RuleId[] = [];
  const doseStart: Dose = { ...input.dose };

  const pain = resolvePain(input);
  if (pain) {
    return pain;
  }

  if (input.pinned) {
    ruleIds.push("pin");
  }

  const modifiers = applyReadinessDose(doseStart, input);
  ruleIds.push(...modifiers.ruleIds);
  if (input.pinned) {
    return result(
      input.exercise.id,
      modifiers.dose,
      ruleIds,
      describePinned(modifiers),
    );
  }

  return applyUnpinnedResolution(input, modifiers, ruleIds);
}
