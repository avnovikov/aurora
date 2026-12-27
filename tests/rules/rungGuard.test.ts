import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EXERCISE_GRAPH, requireExercise } from "../../src/data/exerciseGraph";
import { GUARDED_LADDERS, guardedNeighbours, isGuarded } from "../../src/data/guardedRungs";
import { EQUIPMENT_IDS } from "../../src/domain/program";
import type { ExerciseMemory, Readiness, RungProgress, SkillTier } from "../../src/domain/types";
import type { AthleteState } from "../../src/plan/dayPreview";
import { generateBlock } from "../../src/plan/generateBlock";
import { currentRungs } from "../../src/plan/goalRung";
import { planTemplateSession } from "../../src/plan/planTemplateSession";
import { lightenPlannedSession } from "../../src/rules/lightenPlannedSession";
import { inferChainStatus } from "../../src/progress/chainMap";
import { plateauOf } from "../../src/rules/rungPlateau";
import { countGuardedSession } from "../../src/rules/rungSession";
import { applySetLogToMemory, declareSkillTier, emptyMemory, loadMemories, recordBestReps } from "../../src/session/history";
import { useMemoryStorage } from "../helpers/storage";

const FROG = "ntc_straight_arm_frog_stand";
const TUCK = "hf_32";
const ADVANCED_TUCK = "ntc_advanced_tuck_planche";
const STRADDLE = "hf_33";
const HALF_LAY = "ntc_half_lay_planche";
const FULL = "hf_34";
const LEG_RAISE = "hf_122";
const TUCK_FLAG = "ntc_tuck_dragon_flag";
const DRAGON_FLAG = "hf_108";

const DAY_MS = 86_400_000;
const START = Date.parse("2026-01-05T08:00:00Z");
const STORED_TUCK = { ...emptyMemory(TUCK), lastSessionAt: "2026-01-05T08:00:00Z" };
const storedSet = { exerciseId: TUCK, prescribedReps: 18, completedReps: 18, targetRir: 2, stopReason: "completed" };

useMemoryStorage(() => ({
  "aurora.poc.memory.v2": JSON.stringify({ [TUCK]: STORED_TUCK }),
  // Newest first, as the app stores it.
  "aurora.poc.history.v1": JSON.stringify(
    ["2026-01-08T08:00:00Z", "2026-01-05T08:00:00Z"].map((completedAt, index) => ({
      id: `h${index}`, completedAt, templateId: "t", templateName: "T", evaluation: "on_target", setCount: 1, exerciseIds: [TUCK], sets: [storedSet],
    })),
  ),
}));

type Memories = Record<string, ExerciseMemory>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(START);
});
afterEach(() => vi.useRealTimers());

const later = (days: number): void => void vi.setSystemTime(Date.now() + days * DAY_MS);
const weeksIn = (): number => (Date.now() - START) / DAY_MS / 7;
const athlete = (memories: Memories): AthleteState => ({
  memories, history: [], jointHistory: [], equipment: [...EQUIPMENT_IDS], excluded: [], deloadActive: false, level: "intermediate",
});
const pick = (memories: Memories, id: string, tier: SkillTier): Memories => declareSkillTier(memories, id, tier, new Date()).memories;
const start = (id: string, tier: SkillTier): Memories => pick({}, id, tier);

/** The day's main move, as the athlete gets it. */
function mainMove(goal: string, memories: Memories) {
  const state = athlete(memories);
  const template = generateBlock({ kind: "skill", target: goal, context: state, newId: () => "g" })[0]!;
  return planTemplateSession({ template, athlete: state }).work[0]!;
}

/** Log one session of a move, three equal sets. */
function log(memories: Memories, id: string, want: number, did: number, options: { stop?: string; lightDay?: boolean; deload?: boolean } = {}): Memories {
  const stopReason = options.stop ?? (did < want ? "muscular_failure" : "completed");
  const entries = Array.from({ length: 3 }, () => ({ exerciseId: id, prescribedReps: want, completedReps: did, targetRir: 2, stopReason }));
  const withBest = recordBestReps(memories, id, did, EXERCISE_GRAPH[id], new Date());
  return applySetLogToMemory(withBest, { entries } as Parameters<typeof applySetLogToMemory>[1], { ...options, now: new Date() });
}

/** Train the prescribed main move three times a week; `best` is what the athlete can do. */
function train(goal: string, memories: Memories, best: Record<string, number>, weeks: number, stop?: string) {
  let current = memories;
  const days: { id: string; week: number; dose: number }[] = [];
  for (let session = 0; session < weeks * 3; session += 1) {
    const { exerciseId, dose } = mainMove(goal, current);
    days.push({ id: exerciseId, week: weeksIn(), dose: dose.reps });
    const did = Math.min(dose.reps, best[exerciseId] ?? 0);
    current = log(current, exerciseId, dose.reps, did, did < dose.reps ? { stop } : {});
    later(7 / 3);
  }
  return { days, memories: current };
}

const rungOf = (memories: Memories, id: string): RungProgress => memories[id]!.rung!;

describe("rushing guard (#447)", () => {
  it("only lists steps that have Library standards", () => {
    const ids = GUARDED_LADDERS.flatMap(({ rungs, goals }) => [...rungs, ...goals]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(requireExercise(id).standards, id).toBeTruthy();
    }
  });

  it("moves a strong athlete up after six weeks, not before", () => {
    const { days } = train(FULL, start(TUCK, "intermediate"), { [TUCK]: 60, [ADVANCED_TUCK]: 30 }, 8);
    const first = days.find(({ id }) => id !== TUCK)!;
    expect(first.id).toBe(ADVANCED_TUCK);
    expect(first.week).toBeGreaterThanOrEqual(6);
    expect(first.week).toBeLessThan(7);
  });

  it("keeps an athlete with an 8-second tuck off the advanced tuck", () => {
    const { days } = train(FULL, start(TUCK, "intermediate"), { [TUCK]: 8 }, 12);
    expect(days.map(({ id }) => id)).not.toContain(ADVANCED_TUCK);
  });

  it("does not go on to half-lay after one long straddle and failed sets", () => {
    let memories = start(STRADDLE, "intermediate");
    memories = recordBestReps(memories, STRADDLE, 16, EXERCISE_GRAPH[STRADDLE], new Date());
    for (let session = 0; session < 5; session += 1) {
      memories = log(memories, STRADDLE, 5, 1);
      expect(mainMove(FULL, memories).exerciseId).not.toBe(HALF_LAY);
      later(3);
    }
  });

  it("does not move the path when a hard step is tried once", () => {
    let memories = log(start(TUCK, "intermediate"), TUCK, 18, 18);
    memories = log(memories, STRADDLE, 3, 3);
    expect(mainMove(FULL, memories).exerciseId).toBe(TUCK);
  });

  it("guards the dragon flag steps too", () => {
    const { days } = train(DRAGON_FLAG, start(LEG_RAISE, "intermediate"), { [LEG_RAISE]: 40, [TUCK_FLAG]: 20 }, 8);
    expect(days.find(({ id }) => id === TUCK_FLAG)!.week).toBeGreaterThanOrEqual(6);
  });

  it("says what is left before the next step", () => {
    const memories = log(start(TUCK, "intermediate"), TUCK, 18, 18);
    expect(mainMove(FULL, memories).reason).toContain("Next: Advanced Tuck Planche, after 1 good session and 6 more weeks on this step");
  });
});

describe("every elite path (#451)", () => {
  it("leaves ordinary moves on a path to the usual rules", () => {
    for (const id of ["hollow_hold", "pullup", "scapular_pull", "hf_2", "hf_6", "hf_25", "pistol_squat", "wall_handstand"]) {
      expect(isGuarded(id), id).toBe(false);
    }
  });

  it.each([
    ["front lever", "hf_58", "hf_57"],
    ["back lever", "hf_62", "hf_61"],
    ["human flag", "hf_112", "ntc_tuck_human_flag"],
    ["one-arm push-up", "hf_8", "ntc_incline_one_arm_push_up"],
    ["manna", "hf_107", "hf_106"],
  ])("keeps a strong athlete on a %s step for six weeks", (_, goal, step) => {
    const best = Object.fromEntries(Object.keys(EXERCISE_GRAPH).map((id) => [id, 200]));
    const { days } = train(goal, start(step, "intermediate"), best, 8);
    expect(days[0]!.id).toBe(step);
    const first = days.find(({ id }) => id !== step)!;
    expect(first.week).toBeGreaterThanOrEqual(6);
    expect(first.week).toBeLessThan(7);
  });

  it("says so on the progress page when a finished step has nothing harder after it", () => {
    let memories = start("hf_107", "intermediate");
    for (let week = 0; week < 8; week += 1) {
      const dose = mainMove("hf_107", memories).dose.reps;
      memories = log(memories, "hf_107", dose, dose);
      later(7);
    }
    expect(inferChainStatus(requireExercise("hf_107"), memories["hf_107"], EXERCISE_GRAPH).reason).toBe("Advanced level · nothing harder on this path");
  });

  it("brings back the muscle-up the athlete is training for, whichever it is", () => {
    expect(guardedNeighbours("ntc_muscle_up_negative").nextIds).toEqual(["fedb_kipping_muscle_up", "hf_56", "muscle_up"]);
    expect(guardedNeighbours("hf_56").previousId).toBe("ntc_muscle_up_negative");
  });
});

describe("short tries of the next step (#451)", () => {
  const twoGood = (): Memories => log(log(start(TUCK, "intermediate"), TUCK, 18, 18), TUCK, 18, 18);
  const tryLine = (cautions: readonly string[]): string | undefined => cautions.find((text) => text.startsWith("First, "));

  it("opens the day once the step is good enough, for one main set", () => {
    const once = mainMove(FULL, log(start(TUCK, "intermediate"), TUCK, 18, 18));
    expect(tryLine(once.cautions)).toBeUndefined();
    const twice = mainMove(FULL, twoGood());
    expect(twice.exerciseId).toBe(TUCK);
    expect(tryLine(twice.cautions)).toBe("First, 2 short tries of Advanced Tuck Planche, up to 2 s each. Stop before your form breaks. No need to log them.");
    expect(twice.dose.sets).toBe(once.dose.sets - 1);
  });

  it("has none on a poor night, in a deload week, with a sore joint, or on the easier day", () => {
    const memories = twoGood();
    const plan = (over: Partial<AthleteState>, day = 0, readiness?: Readiness) => {
      const state = { ...athlete(memories), ...over };
      const template = generateBlock({ kind: "skill", target: FULL, context: state, newId: () => "g" })[day]!;
      return planTemplateSession({ template, athlete: state, ...(readiness ? { readiness } : {}) }).work.flatMap(({ cautions }) => cautions);
    };
    const morning = { sleepQuality: "good" as const, restingHrBpm: 58, painJoints: [] };
    expect(tryLine(plan({}))).toBeDefined();
    expect(tryLine(plan({}, 1))).toBeUndefined();
    expect(tryLine(plan({ deloadActive: true }))).toBeUndefined();
    expect(tryLine(plan({}, 0, { ...morning, sleepQuality: "poor" }))).toBeUndefined();
    expect(tryLine(plan({}, 0, { ...morning, painJoints: ["wrist"] }))).toBeUndefined();
  });

  it("goes away when the day is made lighter after the warm-up", () => {
    const state = athlete(twoGood());
    const template = generateBlock({ kind: "skill", target: FULL, context: state, newId: () => "g" })[0]!;
    const lighter = lightenPlannedSession(planTemplateSession({ template, athlete: state }));
    expect(tryLine(lighter.work[0]!.cautions)).toBeUndefined();
  });

  it("is not offered for a step that was too hard", () => {
    const memories = twoGood();
    const next = { ...emptyMemory(ADVANCED_TUCK), rung: { ...rungOf(memories, TUCK), steppedBack: new Date().toISOString() } };
    expect(tryLine(mainMove(FULL, { ...memories, [ADVANCED_TUCK]: next }).cautions)).toBeUndefined();
  });

  it("does not count when logged by hand, and its weeks do not start early", () => {
    let memories = twoGood();
    for (let session = 0; session < 4; session += 1) {
      memories = log(memories, ADVANCED_TUCK, 6, 6);
    }
    expect(rungOf(memories, ADVANCED_TUCK)).toMatchObject({ sessions: 0, proven: 0 });
    expect(mainMove(FULL, memories).exerciseId).toBe(TUCK);
    for (let week = 0; week < 6; week += 1) {
      later(7);
      memories = log(memories, TUCK, 18, 18);
    }
    memories = log(memories, ADVANCED_TUCK, 1, 1);
    expect(rungOf(memories, ADVANCED_TUCK)).toMatchObject({ sessions: 1, startedAt: new Date().toISOString() });
  });
});

describe("the level follows results (#447)", () => {
  it("rises after two good sessions and falls after two poor ones", () => {
    let memories = log(start(TUCK, "intermediate"), TUCK, 18, 18);
    expect(mainMove(FULL, memories).dose.reps).toBe(18);
    memories = log(memories, TUCK, 18, 18);
    expect(mainMove(FULL, memories).dose.reps).toBe(28);

    memories = log(memories, TUCK, 28, 20);
    expect(mainMove(FULL, memories).dose.reps).toBe(28);
    memories = log(memories, TUCK, 28, 20);
    expect(mainMove(FULL, memories)).toMatchObject({ exerciseId: TUCK, dose: { reps: 18 } });
  });

  it("starts at a level set by hand, then corrects one set too high", () => {
    const unfinished = log(start(TUCK, "beginner"), TUCK, 8, 8);
    const picked = pick(unfinished, STRADDLE, "intermediate");
    expect(mainMove(FULL, picked).exerciseId).toBe(STRADDLE);
    const { days } = train(FULL, picked, { [TUCK]: 20 }, 6);
    expect(days.at(-1)!.id).not.toBe(STRADDLE);
  });

  /** One session of Straight-Arm Frog Stand with these holds, all on target. */
  const frogDay = (holds: readonly number[], stopReason = "completed"): Memories => {
    const entries = holds.map((hold) => ({
      exerciseId: FROG, prescribedReps: stopReason === "completed" ? hold : 40, completedReps: hold, targetRir: 2, stopReason,
    }));
    return applySetLogToMemory(recordBestReps({}, FROG, Math.max(...holds), EXERCISE_GRAPH[FROG], new Date()), { entries } as Parameters<typeof applySetLogToMemory>[1], { now: new Date() });
  };

  it("keeps the athlete on a step they held well, even after a lighter first set (#453)", () => {
    const memories = frogDay([18, 25, 25, 31, 25]);
    expect(rungOf(memories, FROG)).toMatchObject({ reached: true, proven: 0 });
    expect(mainMove(FULL, memories).exerciseId).toBe(FROG);
    expect(mainMove(FULL, frogDay([18, 25, 25, 31, 25], "muscular_failure")).exerciseId).not.toBe(FROG);
  });

  it("starts a step without results at its intermediate dose at most (#453)", () => {
    const memories = frogDay([60, 60, 60, 60, 60]);
    const state = athlete(memories);
    const template = generateBlock({ kind: "skill", target: FULL, context: state, newId: () => "g" })[1]!;
    const easier = planTemplateSession({ template, athlete: state }).work[0]!;
    expect(easier.exerciseId).toBe("hf_129");
    expect(easier.dose.reps).toBeLessThanOrEqual(38);
  });

  it("lets a level set by hand bring back a step that was too hard", () => {
    let memories = start(ADVANCED_TUCK, "intermediate");
    while (!memories[ADVANCED_TUCK]?.rung?.steppedBack) {
      memories = log(memories, ADVANCED_TUCK, 5, 0);
    }
    expect(mainMove(FULL, memories).exerciseId).toBe(TUCK);
    memories = pick(memories, ADVANCED_TUCK, "intermediate");
    expect(mainMove(FULL, memories).exerciseId).toBe(ADVANCED_TUCK);
  });

  it.each([
    ["a light day", { lightDay: true }],
    ["a deload week", { deload: true }],
    ["pain", { stop: "pain" }],
    ["skipped sets", { stop: "skipped" }],
  ])("does not count %s for or against", (_, options) => {
    const before = log(start(TUCK, "intermediate"), TUCK, 18, 18);
    const { good, proven, poor, level } = rungOf(before, TUCK);
    const after = log(log(before, TUCK, 18, 2, options), TUCK, 18, 2, options);
    expect(rungOf(after, TUCK)).toMatchObject({ good, proven, poor, level });
  });

  it("starts a step again after a long break", () => {
    let memories = log(start(TUCK, "intermediate"), TUCK, 18, 18);
    later(60);
    memories = log(memories, TUCK, 18, 18);
    expect(rungOf(memories, TUCK)).toMatchObject({ proven: 1, sessions: 1, startedAt: new Date().toISOString() });
  });

  it("reads sessions logged before the guard existed", () => {
    expect(rungOf(loadMemories(), TUCK)).toMatchObject({ proven: 2, sessions: 2, startedAt: "2026-01-05T08:00:00.000Z" });
  });
});

describe("going back a step (#447)", () => {
  it("stays on the easier step for three weeks or more, and says why", () => {
    const { days } = train(FULL, start(TUCK, "intermediate"), { [TUCK]: 60 }, 16);
    const tries = days.filter(({ id }) => id === ADVANCED_TUCK).map(({ week }) => week);
    const gaps = tries.slice(1).map((week, index) => week - tries[index]!).filter((gap) => gap > 1);
    expect(gaps.length).toBeGreaterThan(0);
    for (const gap of gaps) {
      expect(gap).toBeGreaterThanOrEqual(3);
    }
  });

  it("brings the harder step back after a good session, not after a mixed one", () => {
    let memories = log(log(start(TUCK, "intermediate"), TUCK, 18, 18), TUCK, 18, 18);
    const tooHard = { ...rungOf(memories, TUCK), steppedBack: new Date().toISOString() };
    memories = { ...memories, [ADVANCED_TUCK]: { ...emptyMemory(ADVANCED_TUCK), rung: tooHard } };
    later(41);
    memories = log(memories, TUCK, 18, 18);
    later(2);
    const mixedDay = [18, 18, 17].map((did) => ({ exerciseId: TUCK, prescribedReps: 18, completedReps: did, stopReason: "completed" }));
    const afterMixed = countGuardedSession(memories, mixedDay, (id) => EXERCISE_GRAPH[id], { now: new Date() });
    expect(rungOf(afterMixed, ADVANCED_TUCK).steppedBack).toBeDefined();
    expect(rungOf(log(memories, TUCK, 18, 18), ADVANCED_TUCK).steppedBack).toBeUndefined();
  });

  it("tells the athlete which step was too hard", () => {
    let memories = start(ADVANCED_TUCK, "intermediate");
    while (!memories[ADVANCED_TUCK]?.rung?.steppedBack) {
      memories = log(memories, ADVANCED_TUCK, 5, 0);
    }
    expect(mainMove(FULL, memories).cautions[0]).toContain("Back on this step because Advanced Tuck Planche was too hard");
  });
});

describe("plateau guard (#447)", () => {
  const ago = (days: number): string => new Date(Date.now() - days * DAY_MS).toISOString();
  const stuck = (over: Partial<RungProgress>): ExerciseMemory => ({
    ...emptyMemory(TUCK),
    rung: { level: "beginner", good: 0, proven: 0, poor: 0, sessions: 20, startedAt: ago(60), lastAt: ago(1), best: 12, bestAt: ago(50), ...over },
  });
  const LONG = { startedAt: ago(0), bestAt: ago(0) };

  it.each<[string, Partial<RungProgress>, string | undefined]>([
    ["eight weeks without progress: recover first", {}, "recover"],
    ["too few sessions", { sessions: 15 }, undefined],
    ["a better set lately", { bestAt: "recent" }, undefined],
    ["still stuck, beginner", { ...LONG }, "hold"],
    ["still stuck, intermediate", { ...LONG, level: "intermediate" }, "assist"],
    ["still stuck with a very short best", { ...LONG, best: 1 }, "step_back"],
  ])("%s", (_, over, expected) => {
    const dates = "startedAt" in over ? { startedAt: ago(100), bestAt: ago(90) } : {};
    const recent = over.bestAt === "recent" ? { bestAt: ago(10) } : {};
    expect(plateauOf(requireExercise(TUCK), stuck({ ...over, ...dates, ...recent }))).toBe(expected);
  });

  it("names the plateau for an athlete always one second short, and never moves them up", () => {
    let memories = start(TUCK, "intermediate");
    const seen: string[] = [];
    for (let session = 0; session < 36; session += 1) {
      const { exerciseId, dose, cautions } = mainMove(FULL, memories);
      expect(exerciseId).not.toBe(ADVANCED_TUCK);
      seen.push(...cautions);
      memories = log(memories, exerciseId, dose.reps, Math.min(dose.reps, 7), { stop: "completed" });
      later(7 / 3);
    }
    expect(seen.some((text) => text.includes("No progress on this step"))).toBe(true);
  });

  it("adds the path's harder support move to a stuck athlete's days", () => {
    const state = (over: Partial<RungProgress>): AthleteState => athlete({
      [TUCK]: { ...stuck({ level: "intermediate", startedAt: ago(100), bestAt: ago(90), reached: true, ...over }) },
    });
    const moves = (from: AthleteState): string[][] =>
      generateBlock({ kind: "skill", target: FULL, context: from, newId: () => "g" }).map(({ slots }) => slots.map(({ exerciseId }) => exerciseId));
    const PSEUDO_PLANCHE_PUSH_UP = "hf_9";
    const usual = moves(state({ bestAt: ago(5) }));
    const helped = moves(state({}));
    expect(usual[0]).not.toContain(PSEUDO_PLANCHE_PUSH_UP);
    expect(helped[0]).toContain(PSEUDO_PLANCHE_PUSH_UP);
    expect(helped.map((day) => day.length)).toEqual(usual.map((day) => day.length));
  });

  it("leaves unguarded moves alone", () => {
    const memories = { bodyweight_squat: emptyMemory("bodyweight_squat") };
    const sets = [{ exerciseId: "bodyweight_squat", prescribedReps: 5, completedReps: 5, stopReason: "completed" }];
    expect(countGuardedSession(memories, sets, (id) => EXERCISE_GRAPH[id], { now: new Date() })).toEqual(memories);
    expect(currentRungs("hf_34", athlete({}))).toHaveLength(1);
  });
});
