import type { EquipmentId, GearNeeds, JointHistoryEntry } from "../domain/program";
import type {
  Dose,
  Exercise,
  ResolveInput,
  ResolveResult,
  RuleId,
  SkillTier,
  WeakLink,
} from "../domain/types";
import { tierIndex } from "../domain/skillTier";
import { hasTrainingSignal } from "../progress/chainMap";
import { emptyMemory } from "../progress/levelEvidence";
import { isUsableByAthlete } from "../safety/suitableExercise";
import { applyLightDayDose, isLightDay } from "./lightDay";
import {
  applySkillDoseForContext,
  stepContextFromResolve,
} from "./easierStepDose";
import {
  applySkillDose,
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

/** Gear / exclusion / joint gate for a candidate the resolver is about to pick. */
function canSelect(exercise: Exercise, input: ResolveInput): boolean {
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

function painSwap(input: ResolveInput): Exercise | null {
  const { exercise, readiness, graph } = input;
  const painJoints = readiness.painJoints;
  if (painJoints.length === 0) {
    return null;
  }
  const hitsPain = exercise.joints.some((j) => painJoints.includes(j));
  if (!hitsPain) {
    return null;
  }
  const alternatives = Object.values(graph).filter(
    (candidate) =>
      candidate.id !== exercise.id &&
      candidate.pattern === exercise.pattern &&
      !candidate.joints.some((j) => painJoints.includes(j)) &&
      canSelect(candidate, input),
  );
  // Never answer pain with a harder move when an equal or easier one is there (#443).
  return alternatives.find((item) => levelOf(item) <= levelOf(exercise)) ?? alternatives[0] ?? null;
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
  // First exposure: soft min(3) seed. Otherwise keep the day dose and apply
  // the harder move's own tier / proven best (#342).
  const seed = hasTrainingSignal(harderMemory)
    ? dose
    : { ...dose, reps: Math.min(dose.reps, 3) };
  const dosed = applySkillDose(seed, harder, harderMemory, { provenBestFloor: true });
  return result(
    harder.id,
    dosed.dose,
    [...ruleIds, "advance"],
    `Advanced to ${harder.name} (skill / standard met)`,
  );
}

function tryStall(
  exercise: Exercise,
  dose: Dose,
  input: ResolveInput,
  ruleIds: RuleId[],
): ResolveResult | null {
  if (input.memory.sessionsBelowFloor < STALL_BELOW_FLOOR_SESSIONS) {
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
  return result(
    input.exercise.id,
    nextDose,
    [...ruleIds, "hold"],
    describeHold(modifiers, tierNote),
  );
}

/**
 * Resolves one slot: pain → pin → light day / deload → skill dose → advance → stall → hold.
 * Advance / pain / stall only select moves the athlete can do when equipment is set (#285).
 * Pure; no DOM or Bluetooth.
 */
export function resolveSlot(input: ResolveInput): ResolveResult {
  const ruleIds: RuleId[] = [];
  const doseStart: Dose = { ...input.dose };

  const swap = painSwap(input);
  if (swap) {
    return result(
      swap.id,
      doseStart,
      ["pain"],
      `Pain on loaded joint; swapped to ${swap.name}`,
    );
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
