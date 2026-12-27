import { AUTO_PICK_EXERCISES, EXERCISE_GRAPH, requireExercise } from "../data/exerciseGraph";
import { GOAL_PATH_ONLY } from "../data/goalPaths";
import {
  STARTER_PROGRAM,
  type SeedExercise,
  type SeedSlot,
  type StarterProgram,
} from "../data/seed";
import { stationsFor, type WarmupStation } from "../data/warmupStations";
import type {
  EquipmentId,
  HistoryEntry,
  JointHistoryEntry,
  SessionFocus,
  WarmupLevel,
} from "../domain/program";
import type {
  Dose,
  ExerciseMemory,
  Readiness,
  ResolveResult,
  RuleId,
  SkillTier,
} from "../domain/types";
import { assessExercise } from "../safety/jointCare";
import { hasUnknownLoad, suitsSoreJoints } from "../safety/soreJoints";
import { chooseSuitableExercise, type SuitableChoice } from "../safety/suitableExercise";
import { tierIndex } from "../domain/skillTier";
import { goalSlotLabel, goalStepNote } from "../plan/goalLabel";
import { easierOnPath, goalLinks } from "../plan/goalRung";
import { familyOf, usableMembers } from "../plan/ladderSteps";
import { emptyMemory } from "../session/history";
import {
  findSlotAlternate,
  lastConsecutiveSameZone,
  pickSlotExerciseForVariety,
} from "./consecutiveVariety";
import { ensureNeverLoggedWorkMove, type NeverLoggedContext } from "./newExercise";
import { isLightDay } from "./lightDay";
import { nextStepTry, type NextStepTry } from "./nextStepTry";
import { resolveSlot } from "./resolveSlot";
import { rungNote } from "./rungNotes";
import { resolveWarmupStations } from "./resolveWarmupStations";
import { warmupLevelForTargets } from "./warmupLevel";
import { buildCooldownView, buildWarmupView, type WarmupStep } from "./warmupPlan";

export interface PlannedWorkItem {
  slotId: string;
  label: string;
  exerciseId: string;
  exerciseName: string;
  dose: Dose;
  restSeconds: number;
  ruleIds: ResolveResult["ruleIds"];
  reason: string;
  doodlePath?: string;
  cues: string[];
  /** One-line description and how-to steps from the curated Library text. */
  summary?: string;
  steps?: string[];
  /** Past-injury notes to keep in mind on this move (may be empty). */
  cautions: string[];
}

/** A slot not trained today: its move loads a sore joint and nothing suitable replaces it (#446). */
export interface LeftOutItem {
  slotId: string;
  exerciseId: string;
  exerciseName: string;
  /** The sore joints this move loads. */
  joints: string[];
}

/** One slot's outcome before the session is put together. */
type SlotPlan = PlannedWorkItem & { leftOut?: true };

export interface PlannedSession {
  programId: string;
  sessionLabel: string;
  readiness: Readiness;
  /**
   * One-tap warmup mini-session (own stations + timings).
   * Not work prescriptions; runs before `work`.
   */
  warmup: WarmupStep[];
  /** Level the warm-up was picked for (older persisted sessions may lack it). */
  warmupLevel?: WarmupLevel;
  work: PlannedWorkItem[];
  /** Moves dropped today for a sore joint; absent when there are none (#446). */
  leftOut?: LeftOutItem[];
  /**
   * Optional cool-down stretches offered after the last work item (may be empty).
   * Older persisted sessions may lack it.
   */
  cooldown?: WarmupStep[];
  lightDay: boolean;
  /** True when a manual deload week shaped this session. */
  deload: boolean;
}

export interface PlanSessionOptions {
  history?: readonly HistoryEntry[];
  focus?: SessionFocus;
  /** Manual deload week: light-day dose, no progression advance. */
  deloadActive?: boolean;
  /** Past joint injuries; unsafe moves are swapped, risky ones flagged. */
  jointHistory?: readonly JointHistoryEntry[];
  /** Gear the user owns; unsuitable moves are filtered before selection (#285). */
  equipment?: readonly EquipmentId[];
  /** Exercise ids the user never wants planned; filtered before selection. */
  excluded?: readonly string[];
  /** Overrides the level derived from the athlete's tier in the target family. */
  warmupLevel?: WarmupLevel;
  /** Plan level when set; feeds easier-step athlete tier (#373). */
  planLevel?: SkillTier;
  blockVariety?: {
    avoid: ReadonlySet<string>;
    goalFamily?: string;
  };
}

/** Inputs shared by every slot in one planned session. */
interface DayContext {
  readiness: Readiness;
  memories: Record<string, ExerciseMemory>;
  deloadActive: boolean;
  jointHistory: readonly JointHistoryEntry[];
  equipment?: readonly EquipmentId[];
  excluded: readonly string[];
  planLevel?: PlanSessionOptions["planLevel"];
  blockVariety?: PlanSessionOptions["blockVariety"];
}

interface SlotContext extends DayContext {
  /** Moves already given in this session; grows slot by slot. */
  usedToday: ReadonlySet<string>;
}

function warmupStationsFor(program: StarterProgram, level: WarmupLevel): WarmupStation[] {
  return stationsFor(program.warmupByLevel[level], program.warmupHoldSeconds);
}

function cooldownStationsFor(program: StarterProgram): WarmupStation[] {
  return stationsFor(program.cooldownStationIds ?? []);
}

const SWAP_RULE = {
  excluded: "excluded",
  gear: "equipment",
  joints: "joint_history",
} as const satisfies Record<NonNullable<SuitableChoice["cause"]>, RuleId>;

/** Caller's level, else the athlete's tier in the target family (unknown → beginner). */
function pickWarmupLevel(
  program: StarterProgram,
  memories: Record<string, ExerciseMemory>,
  override: WarmupLevel | undefined,
): WarmupLevel {
  return override ?? warmupLevelForTargets(program.targetExerciseIds ?? [], memories);
}


/** An ordinary slot never reaches a step kept for goal paths: it holds, or steps back past it (#443). */
function withoutPathOnlyLinks(exercise: SeedExercise): SeedExercise {
  let easierId = exercise.easierId;
  while (easierId && GOAL_PATH_ONLY.has(easierId)) {
    easierId = EXERCISE_GRAPH[easierId]?.easierId;
  }
  const { harderId } = exercise;
  return { ...exercise, easierId, harderId: harderId && GOAL_PATH_ONLY.has(harderId) ? undefined : harderId };
}

/** On a goal slot the path's neighbours replace the Library's; a held slot ("below") never advances (#443). */
function withGoalLinks(slot: SeedSlot, exercise: SeedExercise, context: SlotContext): SeedExercise {
  const links = slot.goalId ? goalLinks(slot.goalId, exercise.id, context) : undefined;
  const linked = links
    ? { ...exercise, easierId: links.belowId, harderId: links.nextId }
    : withoutPathOnlyLinks(exercise);
  return slot.goalStep === "below" ? { ...linked, harderId: undefined } : linked;
}

/** Label and next-step note of a goal slot, for the move really given. `paused`: a sore joint took it off the path. */
function goalText(slot: SeedSlot, chosenId: string, context: SlotContext, paused: boolean): { label: string; note?: string } {
  if (!slot.goalId) {
    return { label: slot.label };
  }
  if (paused) {
    return { label: requireExercise(chosenId).name };
  }
  const nextId = goalLinks(slot.goalId, chosenId, context)?.nextId;
  return {
    label: goalSlotLabel(slot.goalId, chosenId),
    note: slot.goalStep === "below" ? undefined : goalStepNote(chosenId, nextId, context.memories[chosenId]),
  };
}

function resolveFrom(start: SeedExercise, slot: SeedSlot, context: SlotContext): ResolveResult {
  return resolveSlot({
    exercise: withGoalLinks(slot, start, context),
    memory: context.memories[start.id] ?? emptyMemory(start.id),
    readiness: context.readiness,
    dose: { ...slot.dose },
    pinned: slot.pinned,
    weakLinks: [],
    graph: EXERCISE_GRAPH,
    memories: context.memories,
    deloadActive: context.deloadActive,
    equipment: context.equipment,
    excluded: context.excluded,
    jointHistory: context.jointHistory,
    planLevel: context.planLevel,
    painSwapPool: AUTO_PICK_EXERCISES,
    usedToday: context.usedToday,
  });
}

/**
 * Pick a usable starting move, then resolve (advance only into usable harder
 * moves). Suitability is filtered before selection — never resolve into an
 * unusable harder move and fall back afterward (#285).
 */
function planWorkItem(
  slot: SeedSlot,
  exerciseId: string,
  context: SlotContext,
  varietyReason?: string,
): SlotPlan {
  const exercise = EXERCISE_GRAPH[exerciseId];
  if (!exercise) {
    throw new Error(`Unknown exercise for slot ${slot.id}: ${exerciseId}`);
  }
  const baseCare = chooseSuitableExercise(
    exercise,
    context.jointHistory,
    context.equipment,
    context.excluded,
    slot.goalId ? { below: easierOnPath(exercise.id, context) } : undefined,
  );
  const start = EXERCISE_GRAPH[baseCare.id] ?? exercise;
  const resolved = resolveFrom(start, slot, context);
  const chosen = EXERCISE_GRAPH[resolved.exerciseId] ?? start;
  const ruleIds: RuleId[] = [...resolved.ruleIds];
  const parts: string[] = [];
  if (baseCare.swappedFrom && baseCare.reason) {
    ruleIds.push(SWAP_RULE[baseCare.cause ?? "joints"]);
    parts.push(baseCare.reason);
  }
  parts.push(resolved.reason);
  const forPain = resolved.ruleIds.includes("pain");
  const goal = goalText(slot, chosen.id, context, forPain);
  const cautions = cautionsFor(chosen, forPain ? undefined : baseCare.cautions, context);
  parts.push(...[varietyReason, goal.note].filter((part) => part !== undefined));
  return {
    slotId: slot.id,
    label: goal.label,
    exerciseId: chosen.id,
    exerciseName: chosen.name,
    ...withTryFirst(slot, chosen.id, { dose: resolved.dose, cautions }, context),
    restSeconds: slot.restSeconds,
    ruleIds,
    reason: parts.join(" · "),
    doodlePath: chosen.doodlePath,
    cues: chosen.cues,
    summary: chosen.description,
    steps: chosen.steps,
    leftOut: resolved.leftOut,
  };
}

type DoseAndCautions = Pick<PlannedWorkItem, "dose" | "cautions">;

function withTryFirst(slot: SeedSlot, chosenId: string, plain: DoseAndCautions, context: SlotContext): DoseAndCautions {
  const opening = tryFirst(slot, chosenId, plain.dose, context);
  return opening ? { dose: opening.dose, cautions: [opening.note, ...plain.cautions] } : plain;
}

/** Short tries of the next step before a goal slot's own sets, on a normal day (#451). */
function tryFirst(slot: SeedSlot, chosenId: string, dose: Dose, context: SlotContext): NextStepTry | undefined {
  const { readiness, memories } = context;
  if (!slot.goalId || slot.goalStep === "below" || context.deloadActive || isLightDay(readiness)) {
    return undefined;
  }
  const nextId = goalLinks(slot.goalId, chosenId, context)?.nextId;
  const nextMemory = nextId ? memories[nextId] : undefined;
  return nextStepTry({ exerciseId: chosenId, nextId, dose, memory: memories[chosenId], nextMemory, readiness });
}

/**
 * What to keep in mind: a guarded step's own note (#447), then past-injury
 * notes, those already found for the move or else its own. A
 * hand-picked move without joint data stays, and says what is not known (#446).
 */
function cautionsFor(exercise: SeedExercise, known: string[] | undefined, context: SlotContext): string[] {
  const history = known ?? assessExercise(exercise.name, context.jointHistory).cautions;
  const note = rungNote(exercise, context.memories, (id) => EXERCISE_GRAPH[id]);
  const cautions = note ? [note, ...history] : history;
  return hasUnknownLoad(exercise, context.readiness.painJoints)
    ? [...cautions, "Which joints this move loads is not known. Skip it if it hurts."]
    : cautions;
}

function toLeftOut(item: SlotPlan, painJoints: readonly string[]): LeftOutItem {
  return {
    slotId: item.slotId,
    exerciseId: item.exerciseId,
    exerciseName: item.exerciseName,
    joints: requireExercise(item.exerciseId).joints.filter((joint) => painJoints.includes(joint)),
  };
}

function leftOutField(leftOut: LeftOutItem[]): Pick<PlannedSession, "leftOut"> {
  return leftOut.length > 0 ? { leftOut } : {};
}

/** True when this slot may repeat a move already used earlier today. */
function allowsSameDayRepeat(slot: SeedSlot): boolean {
  return slot.allowConsecutiveRepeat === true || slot.pinned === true;
}

/**
 * Plan each slot, then if resolve/care landed on a move already used today,
 * swap the later slot to another valid move (unless the slot may repeat).
 * A slot with nothing left for a sore joint is dropped and reported (#446).
 */
function planWorkWithVariety(
  program: StarterProgram,
  session: DayContext,
  previousExerciseIds: readonly string[] | null,
): { work: PlannedWorkItem[]; leftOut: LeftOutItem[] } {
  const usedToday = new Set<string>();
  const context: SlotContext = { ...session, usedToday };
  const work: PlannedWorkItem[] = [];
  const leftOut: LeftOutItem[] = [];
  const previous = previousExerciseIds ?? [];
  const hasPrevious = previous.length > 0;

  for (const slot of program.slots) {
    let startId = slot.exerciseId;
    let varietyReason: string | undefined;

    if (hasPrevious) {
      const pick = pickSlotExerciseForVariety(slot, previous, usedToday);
      startId = pick.exerciseId;
      if (pick.swapped) {
        varietyReason = pick.reason;
      }
    }

    let item = planWorkItem(slot, startId, context, varietyReason);
    if (item.leftOut) {
      leftOut.push(toLeftOut(item, context.readiness.painJoints));
      continue;
    }

    if (usedToday.has(item.exerciseId) && !allowsSameDayRepeat(slot)) {
      item = swapAwayDuplicate(slot, item, context, usedToday, previous);
    }
    item = rotateBlockRepeat(slot, item, context, usedToday);

    usedToday.add(item.exerciseId);
    work.push(item);
  }
  return { work, leftOut };
}

/** Only rotate within the slot's ladder and never into a harder resolved move. */
function rotateBlockRepeat(
  slot: SeedSlot,
  item: PlannedWorkItem,
  context: SlotContext,
  usedToday: ReadonlySet<string>,
): PlannedWorkItem {
  const variety = context.blockVariety;
  if (!variety?.avoid.has(item.exerciseId) || allowsSameDayRepeat(slot)) {
    return item;
  }
  const family = familyOf(slot.exerciseId);
  if (!family || family === variety.goalFamily) {
    return item;
  }
  const difficulty = (id: string): number => tierIndex(EXERCISE_GRAPH[id]?.difficulty ?? "beginner");
  const tier = difficulty(item.exerciseId);
  const sameBand = (id: string): boolean => {
    const gap = tier - difficulty(id);
    return gap === 0 || gap === 1;
  };
  const isFresh = (id: string): boolean => !variety.avoid.has(id) && !usedToday.has(id);
  const candidates = usableMembers(family, context)
    .filter(({ exercise }) => sameBand(exercise.id) && isFresh(exercise.id))
    .sort((a, b) => difficulty(b.exercise.id) - difficulty(a.exercise.id));
  const fits = (id: string): boolean =>
    isFresh(id) && sameBand(id) && familyOf(id) === family &&
    suitsSoreJoints(requireExercise(id), context.readiness.painJoints);
  for (const { exercise } of candidates) {
    const alternate = planWorkItem(slot, exercise.id, context);
    if (!alternate.leftOut && fits(alternate.exerciseId)) {
      return {
        ...alternate,
        reason: `Block variety · ${alternate.reason}`,
        ruleIds: [...alternate.ruleIds, "block_variety"],
      };
    }
  }
  return item;
}

/** Replace a colliding move with another valid one; keeps the original if none fit. */
function swapAwayDuplicate(
  slot: SeedSlot,
  item: PlannedWorkItem,
  context: SlotContext,
  usedToday: ReadonlySet<string>,
  previous: readonly string[],
): PlannedWorkItem {
  const yesterday = new Set(previous);
  // Prefer an alternate for the slot's pattern; if resolve lands on another
  // used id, try once more from that landing point.
  let preferredId = slot.exerciseId;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const alternate = findSlotAlternate(
      { pattern: slot.pattern, exerciseId: preferredId },
      usedToday,
      yesterday,
    );
    if (!alternate) {
      return item;
    }
    const swapped = planWorkItem(
      slot,
      alternate.id,
      context,
      `Same-day duplicate · ${alternate.name}`,
    );
    if (!swapped.leftOut && !usedToday.has(swapped.exerciseId)) {
      return {
        ...swapped,
        ruleIds: swapped.ruleIds.includes("same_day_duplicate")
          ? swapped.ruleIds
          : [...swapped.ruleIds, "same_day_duplicate"],
      };
    }
    preferredId = swapped.exerciseId;
  }
  return item;
}

function neverLoggedContextFrom(context: DayContext): NeverLoggedContext {
  return {
    memories: context.memories,
    jointHistory: context.jointHistory,
    equipment: context.equipment,
    excluded: context.excluded,
    readiness: context.readiness,
  };
}

function planWarmup(
  program: StarterProgram,
  memories: Record<string, ExerciseMemory>,
  options: PlanSessionOptions,
  workExerciseIds: readonly string[],
): { warmup: WarmupStep[]; warmupLevel: WarmupLevel } {
  const warmupLevel = pickWarmupLevel(program, memories, options.warmupLevel);
  const stations = resolveWarmupStations(warmupStationsFor(program, warmupLevel), {
    excluded: options.excluded ?? [],
    avoidExerciseIds: workExerciseIds,
  });
  if (stations.length === 0) {
    throw new Error(`Warm-up for ${program.id} resolved empty after exclusions`);
  }
  return { warmup: buildWarmupView(stations), warmupLevel };
}

/**
 * Freezes today's session: warmup + resolved working slots.
 * When the last completed session was the same zone, non-anchor slots rotate.
 */
export function planSession(
  readiness: Readiness,
  program: StarterProgram = STARTER_PROGRAM,
  memories: Record<string, ExerciseMemory> = {},
  options: PlanSessionOptions = {},
): PlannedSession {
  const focus = options.focus;
  const previous =
    focus && options.history
      ? lastConsecutiveSameZone(options.history, focus)
      : null;
  const deloadActive = options.deloadActive === true;
  const slotContext: DayContext = {
    readiness,
    memories,
    deloadActive,
    jointHistory: options.jointHistory ?? [],
    equipment: options.equipment,
    excluded: options.excluded ?? [],
    planLevel: options.planLevel,
    blockVariety: options.blockVariety,
  };
  const planned = planWorkWithVariety(program, slotContext, previous?.exerciseIds ?? null);
  const usedToday = new Set(planned.work.map((item) => item.exerciseId));
  const work = ensureNeverLoggedWorkMove(
    program.slots,
    planned.work,
    neverLoggedContextFrom(slotContext),
    (slot, exerciseId, reason) => planWorkItem(slot, exerciseId, { ...slotContext, usedToday }, reason),
  );
  const { warmup, warmupLevel } = planWarmup(
    program,
    memories,
    options,
    work.map((item) => item.exerciseId),
  );
  const cooldown = buildCooldownView(cooldownStationsFor(program));
  return {
    programId: program.id,
    sessionLabel: program.sessionLabel,
    readiness,
    warmup,
    warmupLevel,
    work,
    ...leftOutField(planned.leftOut),
    cooldown,
    lightDay: work.some((item) => item.ruleIds.includes("light_day")),
    deload: deloadActive,
  };
}
