import { guardedNeighbours, isGuarded } from "../data/guardedRungs";
import { nextSkillTier, SKILL_TIERS, standardsFor, stepDown, tierIndex, workingRepsForTier } from "../domain/skillTier";
import type { Exercise, ExerciseMemory, RungProgress, SkillTier } from "../domain/types";
import { ageInDays, evidenceTier, emptyMemory, RETEST_AFTER_DAYS } from "../progress/levelEvidence";
import { capDose, rirForTier } from "./doseCaps";

/**
 * Keeps an athlete on a skill step until it is really owned, and notices when
 * they are stuck (#447, #451). Every number here is a coaching
 * convention or our own choice, not a measured limit; see
 * docs/superpowers/specs/2026-12-27-rushing-and-plateau-guards-design.md.
 */
export const GOOD_SESSIONS_TO_MOVE = 2;
/** Sommer: first strength gains take about six weeks. */
export const MIN_DAYS_ON_RUNG = 42;
/** Poor sessions in a row before the level, then the step, goes down. */
const POOR_SESSIONS_TO_DROP = 2;
/** Three weeks before a step that was too hard returns. A level also returns once the best set reaches it. */
const RETRY_DAYS = 21;
const PLATEAU_DAYS = 56;
const PLATEAU_SESSIONS = 16;
const PLATEAU_NO_BEST_DAYS = 28;
/** Time to recover and retest before the plateau's next step. */
const PLATEAU_RECOVER_DAYS = 28;

/** The usual reps in reserve of a planned set; `rirForTier` raises it for lower levels. */
const USUAL_RIR = 2;
/** Results raise the dose this far; past it the athlete moves to the next step instead. */
const HIGHEST_RAISED_LEVEL: SkillTier = "advanced";

/** What the guard needs from one logged set. */
export interface RungSet {
  exerciseId: string;
  prescribedReps: number;
  completedReps: number;
  stopReason: string;
}

type Memories = Record<string, ExerciseMemory>;
type ExerciseLookup = (id: string) => Exercise | undefined;

/** The Library's working dose for a level. */
export function doseAt(exercise: Exercise, level: SkillTier): number {
  const standards = standardsFor(exercise);
  return standards ? capDose(workingRepsForTier(standards, level, rirForTier(USUAL_RIR, level)), exercise, level) : 1;
}

/** The highest level whose working dose this many reps or seconds reaches. */
function levelReached(exercise: Exercise, units: number): SkillTier {
  return [...SKILL_TIERS].reverse().find((level) => units >= doseAt(exercise, level)) ?? "novice";
}

/** The next level up or down that really changes the dose. */
function neighbourLevel(exercise: Exercise, from: SkillTier, step: (level: SkillTier) => SkillTier | null): SkillTier | undefined {
  let level = step(from);
  while (level !== null && doseAt(exercise, level) === doseAt(exercise, from)) {
    level = step(level);
  }
  return level ?? undefined;
}

type SessionResult = { kind: "good"; level: SkillTier } | { kind: "mixed" } | { kind: "poor" } | { kind: "ignored" };

/**
 * Good: every set met its target. Poor: a set failed short of it, or half the
 * sets or more fell short. Pain, or nothing done, says nothing about strength.
 */
function judgeSession(exercise: Exercise, sets: readonly RungSet[]): SessionResult {
  const worked = sets.filter(({ stopReason }) => stopReason !== "skipped");
  if (worked.length === 0 || worked.some(({ stopReason }) => stopReason === "pain")) {
    return { kind: "ignored" };
  }
  const short = worked.filter((set) => set.completedReps < set.prescribedReps);
  if (short.some(({ stopReason }) => stopReason === "muscular_failure") || (short.length > 0 && short.length * 2 >= worked.length)) {
    return { kind: "poor" };
  }
  if (short.length > 0 || worked.length < sets.length) {
    return { kind: "mixed" };
  }
  return { kind: "good", level: levelReached(exercise, Math.min(...worked.map(({ completedReps }) => completedReps))) };
}

function newRung(level: SkillTier, at: string): RungProgress {
  return { level, good: 0, proven: 0, poor: 0, sessions: 0, startedAt: at, lastAt: at, best: 0, bestAt: at };
}

/** After a long break the step starts again: neither the time nor the sessions still count. */
function resumed(rung: RungProgress, now: Date): RungProgress {
  const at = now.toISOString();
  return ageInDays(rung.lastAt, now) > RETEST_AFTER_DAYS
    ? { ...rung, good: 0, proven: 0, poor: 0, sessions: 0, startedAt: at, best: 0, bestAt: at }
    : rung;
}

function mayRaiseTo(exercise: Exercise, level: SkillTier, rung: RungProgress, now: Date): boolean {
  if (tierIndex(level) > tierIndex(HIGHEST_RAISED_LEVEL)) {
    return false;
  }
  const { tooHard } = rung;
  return (
    !tooHard ||
    tierIndex(level) < tierIndex(tooHard.level) ||
    ageInDays(tooHard.at, now) >= RETRY_DAYS ||
    rung.best >= doseAt(exercise, level)
  );
}

/** A higher level starts its own count; a session below the level adds nothing. */
function goodInARow(good: number, gap: number): number {
  if (gap > 0) {
    return 1;
  }
  return gap === 0 ? good + 1 : good;
}

function afterGood(exercise: Exercise, rung: RungProgress, level: SkillTier, now: Date): RungProgress {
  const gap = tierIndex(level) - tierIndex(rung.level);
  const isProof = tierIndex(level) >= tierIndex("intermediate");
  const next: RungProgress = {
    ...rung,
    poor: 0,
    level: gap > 0 ? level : rung.level,
    good: goodInARow(rung.good, gap),
    proven: rung.proven + (isProof ? 1 : 0),
    ...(isProof ? { reached: true as const } : {}),
  };
  const higher = neighbourLevel(exercise, next.level, nextSkillTier);
  return next.good >= GOOD_SESSIONS_TO_MOVE && higher && mayRaiseTo(exercise, higher, next, now)
    ? { ...next, level: higher, good: 0 }
    : next;
}

/** A poor session; the second in a row lowers the dose, or asks for the step below when it is already the lowest. */
function afterPoor(exercise: Exercise, rung: RungProgress, now: Date): { rung: RungProgress; stepBack: boolean } {
  const next = { ...rung, good: 0, proven: 0, poor: rung.poor + 1 };
  if (next.poor < POOR_SESSIONS_TO_DROP) {
    return { rung: next, stepBack: false };
  }
  const lower = neighbourLevel(exercise, rung.level, stepDown);
  return lower
    ? { rung: { ...next, poor: 0, level: lower, tooHard: { level: rung.level, at: now.toISOString() } }, stepBack: false }
    : { rung: next, stepBack: true };
}

/** Send the athlete to the step below, to be owned again before this one returns. */
function stepBack(memories: Memories, id: string, now: Date, restartTime: boolean): void {
  const { previousId } = guardedNeighbours(id);
  if (!previousId) {
    return;
  }
  const at = now.toISOString();
  const { rung } = memories[id]!;
  memories[id] = { ...memories[id]!, rung: { ...rung!, good: 0, proven: 0, poor: 0, steppedBack: at } };
  const below = memories[previousId] ?? emptyMemory(previousId);
  const belowRung = below.rung ?? newRung(evidenceTier(below, now) ?? "beginner", at);
  memories[previousId] = {
    ...below,
    rung: { ...belowRung, good: 0, proven: 0, poor: 0, ...(restartTime ? { startedAt: at, sessions: 0, bestAt: at } : {}) },
  };
}

/** The step above may return once this one is owned again: from the start, at its lowest dose. */
function reopenNext(memories: Memories, id: string, now: Date): void {
  for (const nextId of guardedNeighbours(id).nextIds) {
    const next = memories[nextId];
    const since = next?.rung?.steppedBack;
    if (next && since && ageInDays(since, now) >= RETRY_DAYS && isRungOwned(memories[id]!.rung!, now)) {
      memories[nextId] = { ...next, rung: newRung("novice", now.toISOString()) };
    }
  }
}

/**
 * Trained before the athlete belongs on it: the step below is unfinished, or
 * this one was too hard and has not returned. A level set by hand, or having
 * held this step at its target before, makes it theirs.
 */
function isOnlyATry(memories: Readonly<Memories>, id: string, now: Date): boolean {
  const memory = memories[id];
  const rung = memory?.rung;
  if (rung?.steppedBack) {
    return true;
  }
  return !rung?.reached && !isSetByHand(memory) && isStepBelowUnfinished(memories, id, now);
}

function isStepBelowUnfinished(memories: Readonly<Memories>, id: string, now: Date): boolean {
  const { previousId } = guardedNeighbours(id);
  const below = previousId ? memories[previousId]?.rung : undefined;
  return below !== undefined && !isRungOwned(below, now);
}

/** The athlete said they can already hold this step. */
export function isSetByHand(memory: ExerciseMemory | undefined): boolean {
  return memory?.declaredTier !== undefined && tierIndex(memory.declaredTier) >= tierIndex("intermediate");
}

/** A try leaves an empty record, so that one good set does not pass for owning the step. */
function noteTry(memories: Memories, id: string, now: Date): void {
  const memory = memories[id] ?? emptyMemory(id);
  memories[id] = { ...memory, rung: memory.rung ?? newRung("novice", now.toISOString()) };
}

/** A best set at the intermediate standard makes the step theirs, even after a lighter first set. It does not move them up. */
function withReached(exercise: Exercise, rung: RungProgress): RungProgress {
  const standards = standardsFor(exercise);
  return standards && rung.best >= standards.intermediate ? { ...rung, reached: true } : rung;
}

/** Counters and best after a session, before it is judged. */
function withSession(rung: RungProgress, sets: readonly RungSet[], at: string): RungProgress {
  const best = Math.max(...sets.map(({ completedReps }) => completedReps));
  return { ...rung, sessions: rung.sessions + 1, lastAt: at, ...(best > rung.best ? { best, bestAt: at } : {}) };
}

function startOrResume(exercise: Exercise, rung: RungProgress | undefined, sets: readonly RungSet[], now: Date): RungProgress {
  if (!rung) {
    return newRung(levelReached(exercise, Math.max(...sets.map(({ prescribedReps }) => prescribedReps))), now.toISOString());
  }
  // Time on the step starts with its first real session, not with an earlier try.
  return rung.sessions === 0 ? { ...rung, startedAt: now.toISOString() } : resumed(rung, now);
}

/** Light and deload days only show that training goes on; they judge nothing. */
function countEasyDay(memories: Memories, id: string, now: Date): void {
  const memory = memories[id];
  if (memory?.rung) {
    memories[id] = { ...memory, rung: { ...resumed(memory.rung, now), lastAt: now.toISOString() } };
  }
}

/** Count one exercise's normal session: its level, and whether to go back a step. */
function countSession(memories: Memories, exercise: Exercise, sets: readonly RungSet[], now: Date): void {
  const result = judgeSession(exercise, sets);
  if (result.kind === "ignored") {
    return;
  }
  const { id } = exercise;
  const memory = memories[id] ?? emptyMemory(id);
  const rung = withSession(startOrResume(exercise, memory.rung, sets, now), sets, now.toISOString());
  const save = (next: RungProgress): void => {
    memories[id] = { ...memory, rung: next };
  };
  if (result.kind === "good") {
    save(withReached(exercise, afterGood(exercise, rung, result.level, now)));
    reopenNext(memories, id, now);
  } else if (result.kind === "mixed") {
    save(withReached(exercise, { ...rung, good: 0 }));
  } else {
    const after = afterPoor(exercise, rung, now);
    save(after.rung);
    if (after.stepBack) {
      stepBack(memories, id, now, false);
    }
  }
  if (plateauOf(exercise, memories[id]!, now) === "step_back") {
    stepBack(memories, id, now, true);
  }
}

/** Fold one finished session into the guarded steps it trained. Other moves are untouched. */
export function countGuardedSession(
  memories: Readonly<Memories>,
  sets: readonly RungSet[],
  exerciseOf: ExerciseLookup,
  options: { now: Date; isEasyDay?: boolean },
): Memories {
  const next = { ...memories };
  for (const id of new Set(sets.map(({ exerciseId }) => exerciseId))) {
    const exercise = isGuarded(id) ? exerciseOf(id) : undefined;
    if (!exercise?.standards) {
      continue;
    }
    if (isOnlyATry(memories, id, options.now)) {
      noteTry(next, id, options.now);
    } else if (options.isEasyDay) {
      countEasyDay(next, id, options.now);
    } else {
      countSession(next, exercise, sets.filter(({ exerciseId }) => exerciseId === id), options.now);
    }
  }
  return next;
}

/** Whole days still to spend on this step. */
function daysLeft(rung: RungProgress, now: Date): number {
  return Math.max(0, Math.ceil(MIN_DAYS_ON_RUNG - ageInDays(rung.startedAt, now)));
}

/** Two good sessions at the intermediate dose or more, long enough on the step, and no fresh failure. */
export function isRungOwned(rung: RungProgress, now: Date = new Date()): boolean {
  return isGoodEnough(rung) && daysLeft(rung, now) === 0;
}

/** Owned but for the time on the step. */
function isGoodEnough(rung: RungProgress): boolean {
  return !rung.steppedBack && rung.poor === 0 && rung.proven >= GOOD_SESSIONS_TO_MOVE;
}

/** Good enough for short tries of the next step, but not yet long enough on this one (#451). */
export function mayTryNext(
  exerciseId: string,
  memory: ExerciseMemory | undefined,
  nextMemory: ExerciseMemory | undefined,
  now: Date = new Date(),
): boolean {
  const rung = memory?.rung;
  const wasTooHard = nextMemory?.rung?.steppedBack !== undefined;
  if (!isGuarded(exerciseId) || !rung || wasTooHard) {
    return false;
  }
  return isGoodEnough(rung) && daysLeft(rung, now) > 0;
}

function counted(count: number, one: string, many: string): string[] {
  if (count <= 0) {
    return [];
  }
  return [`${count} ${count === 1 ? one : many}`];
}

/** What is still missing before the next step, in words; empty when nothing is. */
export function gateLeft(rung: RungProgress | undefined, now: Date = new Date()): string {
  if (!rung) {
    return `${GOOD_SESSIONS_TO_MOVE} good sessions and at least ${MIN_DAYS_ON_RUNG / 7} weeks`;
  }
  const sessions = Math.max(Math.min(rung.poor, 1), GOOD_SESSIONS_TO_MOVE - rung.proven);
  return [
    ...counted(sessions, "good session", "good sessions"),
    ...counted(Math.ceil(daysLeft(rung, now) / 7), "more week on this step", "more weeks on this step"),
  ].join(" and ");
}

export type Plateau = "recover" | "step_back" | "assist" | "hold";

/**
 * Stuck: eight weeks and sixteen sessions on a step without owning it, and no
 * better set for four weeks. First recover and retest; four weeks later, step
 * back from a very short best, else rely on assistance work. Never harder.
 */
export function plateauOf(exercise: Exercise, memory: ExerciseMemory, now: Date = new Date()): Plateau | undefined {
  const { rung } = memory;
  if (!rung || !canPlateau(rung)) {
    return undefined;
  }
  const days = daysStuck(rung, now);
  if (days < 0) {
    return undefined;
  }
  if (days < PLATEAU_RECOVER_DAYS) {
    return "recover";
  }
  if (hasShortBest(exercise, rung) && guardedNeighbours(exercise.id).previousId) {
    return "step_back";
  }
  return tierIndex(rung.level) >= tierIndex("intermediate") ? "assist" : "hold";
}

/** Under the Library's beginner standard. */
function hasShortBest(exercise: Exercise, rung: RungProgress): boolean {
  const standards = standardsFor(exercise);
  return standards !== null && standards !== undefined && rung.best < standards.beginner;
}

function canPlateau(rung: RungProgress): boolean {
  return !rung.steppedBack && rung.sessions >= PLATEAU_SESSIONS && rung.proven < GOOD_SESSIONS_TO_MOVE;
}

/** Days since the step counted as a plateau; negative before that. */
function daysStuck(rung: RungProgress, now: Date): number {
  return Math.min(ageInDays(rung.startedAt, now) - PLATEAU_DAYS, ageInDays(rung.bestAt, now) - PLATEAU_NO_BEST_DAYS);
}

const PLATEAU_NOTES: Record<Plateau, string> = {
  recover: "No progress on this step for some weeks. Turn on a deload week in Settings, then test your best clean set.",
  step_back: "Still no progress and the best set is short. The next session goes back one step.",
  assist: "Still no progress. Stay on this step and put your effort into the supporting moves of the day.",
  hold: "Still no progress. Stay on this step and build the ordinary strength moves first; extra sets here will not help.",
};

/** What the athlete should know about this step today; undefined when all goes to plan. */
export function rungNote(
  exercise: Exercise,
  memories: Readonly<Memories>,
  exerciseOf: ExerciseLookup,
  now: Date = new Date(),
): string | undefined {
  const memory = memories[exercise.id];
  const nextId = guardedNeighbours(exercise.id).nextIds.find((id) => memories[id]?.rung?.steppedBack);
  if (nextId) {
    return `Back on this step because ${exerciseOf(nextId)?.name ?? "the next one"} was too hard. It returns after three weeks or more, once this one is solid again.`;
  }
  const plateau = memory && plateauOf(exercise, memory, now);
  return plateau && PLATEAU_NOTES[plateau];
}
