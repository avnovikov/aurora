import { guardedNeighbours, isGuarded } from "../data/guardedRungs";
import { isAtLeastTier, nextSkillTier, SKILL_TIERS, standardsFor, stepDown, tierIndex } from "../domain/skillTier";
import type { Exercise, ExerciseMemory, RungProgress, SkillTier } from "../domain/types";
import { ageInDays, emptyMemory, evidenceTier, RETEST_AFTER_DAYS } from "../progress/levelEvidence";
import { plateauOf } from "./rungPlateau";
import { doseAt, GOOD_SESSIONS_TO_MOVE, isRungOwned, isSetByHand, newRung } from "./rungProgress";

/** Counts finished sessions toward the guarded skill steps they trained (#447, #451). */

/** Poor sessions in a row before the level, then the step, goes down. */
const POOR_SESSIONS_TO_DROP = 2;
/** Three weeks before a step that was too hard returns. A level also returns once the best set reaches it. */
const RETRY_DAYS = 21;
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

/** The counters that start again whenever the step or its level does. */
const NO_COUNTS = { good: 0, proven: 0, poor: 0 } as const;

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

/** After a long break the step starts again: neither the time nor the sessions still count. */
function resumed(rung: RungProgress, now: Date): RungProgress {
  const at = now.toISOString();
  return ageInDays(rung.lastAt, now) > RETEST_AFTER_DAYS
    ? { ...rung, ...NO_COUNTS, sessions: 0, startedAt: at, best: 0, bestAt: at }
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
  const isProof = isAtLeastTier(level, "intermediate");
  const next: RungProgress = {
    ...rung,
    poor: 0,
    level: gap > 0 ? level : rung.level,
    good: goodInARow(rung.good, gap),
    proven: rung.proven + (isProof ? 1 : 0),
    ...(isProof ? { reached: true as const } : {}),
  };
  return withRaisedLevel(exercise, next, now);
}

function withRaisedLevel(exercise: Exercise, rung: RungProgress, now: Date): RungProgress {
  const higher = neighbourLevel(exercise, rung.level, nextSkillTier);
  const isReady = rung.good >= GOOD_SESSIONS_TO_MOVE && higher !== undefined && mayRaiseTo(exercise, higher, rung, now);
  return isReady ? { ...rung, level: higher, good: 0 } : rung;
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
function stepBack(memories: Memories, id: string, now: Date, options: { restartTime: boolean }): void {
  const { previousId } = guardedNeighbours(id);
  const memory = memories[id];
  if (!previousId || !memory?.rung) {
    return;
  }
  const at = now.toISOString();
  memories[id] = { ...memory, rung: { ...memory.rung, ...NO_COUNTS, steppedBack: at } };
  const below = memories[previousId] ?? emptyMemory(previousId);
  const belowRung = below.rung ?? newRung(evidenceTier(below, now) ?? "beginner", at);
  const time = options.restartTime ? { startedAt: at, sessions: 0, bestAt: at } : {};
  memories[previousId] = { ...below, rung: { ...belowRung, ...NO_COUNTS, ...time } };
}

/** The steps above that were too hard may return once this one is owned again: from the start, at the lowest dose. */
function reopenNext(memories: Memories, id: string, now: Date): void {
  const rung = memories[id]?.rung;
  if (!rung || !isRungOwned(rung, now)) {
    return;
  }
  for (const nextId of guardedNeighbours(id).nextIds) {
    const next = memories[nextId];
    const since = next?.rung?.steppedBack;
    if (next && since && ageInDays(since, now) >= RETRY_DAYS) {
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

/** The step after a session that says something about strength, and whether it proved too hard to stay on. */
function afterSession(
  exercise: Exercise,
  rung: RungProgress,
  result: Exclude<SessionResult, { kind: "ignored" }>,
  now: Date,
): { rung: RungProgress; stepBack: boolean } {
  switch (result.kind) {
    case "good":
      return { rung: withReached(exercise, afterGood(exercise, rung, result.level, now)), stepBack: false };
    case "mixed":
      return { rung: withReached(exercise, { ...rung, good: 0 }), stepBack: false };
    case "poor":
      return afterPoor(exercise, rung, now);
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
  const started = withSession(startOrResume(exercise, memory.rung, sets, now), sets, now.toISOString());
  const after = afterSession(exercise, started, result, now);
  const counted = { ...memory, rung: after.rung };
  memories[id] = counted;
  if (result.kind === "good") {
    reopenNext(memories, id, now);
  }
  if (after.stepBack) {
    stepBack(memories, id, now, { restartTime: false });
  } else if (plateauOf(exercise, counted, now) === "step_back") {
    stepBack(memories, id, now, { restartTime: true });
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
