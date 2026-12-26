import { requireExercise } from "../data/exerciseGraph";
import { LIBRARY_CATALOGUE } from "../data/libraryCatalogue";
import { tierIndex } from "../domain/skillTier";
import { SESSION_TEMPLATES, TEMPLATE_BY_ID, type SeedExercise } from "../data/seed";
import type {
  BlockEmphasis,
  DayKind,
  JointHistoryEntry,
  SessionTemplate,
  TemplateSlot,
} from "../domain/program";
import { resolveExerciseTiming } from "../domain/timing";
import { estimateSessionDuration } from "../rules/sessionDuration";
import { applySkillDoseForContext } from "../rules/easierStepDose";
import { areaOf } from "../library/facets";
import { prehabFor } from "../safety/prehab";
import { JOINT_LABEL } from "../settings/jointHistory";
import {
  AREA_KINDS,
  blockDayName,
  DAY_KIND_LABELS,
  focusOfKind,
  storedSkillTitle,
  type AreaKind,
} from "./dayKinds";
import {
  easierStep,
  familyOf,
  usableMembers,
  workingStep,
  type LadderMember,
  type StepContext,
} from "./ladderSteps";
import { careSlotFor } from "./jointCareDay";
import { memoryAtLevel } from "./levelDeclare";
import { GENERATED_DAY_PREFIX, newDayId } from "./planDays";
import { AREA_RECIPES, FAMILY_AREA, type LadderSlotSpec } from "./recipes";
import { focusLadder } from "./focusLadder";
import { goalSlotLabel } from "./goalLabel";
import { goalLead, supportMoves, withSupport, type GoalLead } from "./goalDay";
import { explicitBlockTarget, SEED_BY_AREA } from "./blockTarget";

export type BlockKind = AreaKind | "skill";

export interface BlockInput {
  kind: BlockKind;
  /** How many days (1 to 3); default 3. */
  count?: number;
  /** The named move of a skill day, or the goal an area day works toward. */
  target?: string;
  context: StepContext;
  /** Injected in tests for stable ids. */
  newId?: () => string;
}

export const BLOCK_LETTERS = ["A", "B", "C"] as const;
export type BlockLetter = (typeof BLOCK_LETTERS)[number];
const EMPHASIS_BY_LETTER: Record<BlockLetter, BlockEmphasis> = {
  A: "working",
  B: "easier",
  C: "focus",
};
const NEXT_BLOCK_LETTER: Record<BlockLetter, BlockLetter> = {
  A: "B",
  B: "C",
  C: "A",
};
const LETTERS = BLOCK_LETTERS;
const MAX_SLOTS = 5;
/** Slot id of the goal's own ladder. */
const LEAD_SLOT = "lead";

export function isBlockKind(kind: DayKind | undefined): kind is BlockKind {
  return kind === "skill" || AREA_KINDS.some((area) => area === kind);
}

function noUsableExercisesMessage(kind: BlockKind): string {
  return `No usable exercises for ${DAY_KIND_LABELS[kind]} with your equipment, joints and exclusions`;
}

function isNoUsableExercisesError(error: unknown): boolean {
  return error instanceof Error && error.message.startsWith("No usable exercises for ");
}

/** Next emphasis letter in the A → B → C → A cycle. */
export function nextBlockLetter(letter: BlockLetter): BlockLetter {
  return NEXT_BLOCK_LETTER[letter];
}

function generatedDayId(base: string, letter: BlockLetter): string {
  return `${GENERATED_DAY_PREFIX}${base}${letter.toLowerCase()}`;
}

interface DayPlacement {
  letter: BlockLetter;
  blockId: string;
  dayId: string;
}

/** A joint's care move goes into the days that load it. */
const CARE_JOINTS: Record<AreaKind, readonly JointHistoryEntry["joint"][]> = {
  upper: ["shoulder"],
  lower: ["knee", "hip"],
  core: ["lumbar"],
  full: [],
};

export interface SlotPick {
  spec: LadderSlotSpec;
  member: LadderMember;
  goalStep?: "below";
}

/**
 * The seed day whose warm-up, cool-down and time band a generated day
 * borrows. A named skill takes the seed day that trains the same ladder
 * (a handstand day gets the handstand day's wrist preparation); otherwise
 * the area's seed day.
 */
function seedFor(area: AreaKind, target: string | undefined, ctx: StepContext): SessionTemplate {
  const family = target ? familyOf(target, ctx) : undefined;
  const sameLadder = family
    ? SESSION_TEMPLATES.find((template) =>
        template.targetExerciseIds.length === 1 &&
        template.targetExerciseIds.some((id) => familyOf(id, ctx) === family),
      )
    : undefined;
  const seed = sameLadder ?? TEMPLATE_BY_ID[SEED_BY_AREA[area]];
  if (!seed) {
    throw new Error(`Missing seed template ${SEED_BY_AREA[area]}`);
  }
  return seed;
}

/** The strength area a named move belongs to; its ladder's area, else its muscles'. */
function areaKindOfTarget(targetId: string, ctx: StepContext): AreaKind {
  const family = familyOf(targetId, ctx);
  const byFamily = family ? FAMILY_AREA[family] : undefined;
  const byMuscles = areaOf(requireExercise(targetId));
  return byFamily ?? (byMuscles === "upper" || byMuscles === "lower" || byMuscles === "core" ? byMuscles : "full");
}

function leadSpec(targetId: string, ctx: StepContext): LadderSlotSpec | undefined {
  const family = familyOf(targetId, ctx);
  if (!family) {
    return undefined;
  }
  const exercise = requireExercise(targetId);
  const lead = { id: LEAD_SLOT, label: exercise.name, family, pattern: exercise.pattern };
  return { ...lead, tooHard: harderThanGoal(exercise, family, ctx) };
}

/** Members of the goal's own ladder that are harder than the goal: no way to work toward it (#443). */
function harderThanGoal(goal: SeedExercise, family: string, ctx: StepContext): string[] {
  const members = usableMembers(family, ctx);
  const rank = members.find(({ exercise }) => exercise.id === goal.id)?.rank;
  const level = tierIndex(goal.difficulty ?? "beginner");
  return members
    .filter((member) => (rank !== undefined && member.rank > rank) || tierIndex(member.exercise.difficulty ?? "beginner") > level)
    .map(({ exercise }) => exercise.id);
}

/**
 * The ladders a block trains, with the goal's ladder (if any) first. A goal
 * with a path fills its own slot (`path`), so its ladder is not a lead here;
 * the ladder its current step sits on is left out, since the step covers it.
 */
function recipeFor(input: BlockInput, path: GoalLead | undefined): { specs: LadderSlotSpec[]; lead?: LadderSlotSpec; area: AreaKind } {
  const { kind, target, context } = input;
  if (kind === "skill" && !target) {
    throw new Error("A skill day needs a named move");
  }
  const area = kind === "skill" ? areaKindOfTarget(target!, context) : kind;
  if (path) {
    const covered = path.move ? familyOf(path.move.exercise.id, context) : undefined;
    const specs = AREA_RECIPES[area].filter((spec) => spec.family !== covered);
    return { specs: specs.slice(0, path.move ? MAX_SLOTS - 1 : MAX_SLOTS), area };
  }
  const lead = target ? leadSpec(target, context) : undefined;
  const base = AREA_RECIPES[area].filter((spec) => spec.family !== lead?.family);
  const specs = lead ? [lead, ...base] : [...base];
  return { specs: specs.slice(0, MAX_SLOTS), lead, area };
}

/** Moves already taken: in this day (never repeat) and in the block's earlier days (day C avoids them). */
interface Used {
  day: ReadonlySet<string>;
  block: ReadonlySet<string>;
}

function pickFor(spec: LadderSlotSpec, emphasis: BlockEmphasis, context: StepContext, used: Used): LadderMember | undefined {
  const ctx = spec.tooHard ? { ...context, excluded: [...context.excluded, ...spec.tooHard] } : context;
  const inBlock = new Set([...used.day, ...used.block]);
  if (emphasis === "easier") {
    // Same working step A would take (ignore siblings), then one rung down; soft-avoid
    // block collisions on the easier pick (#344).
    const working = workingStep(spec.family, ctx, used.day);
    if (!working) {
      return undefined;
    }
    return (
      easierStep(spec.family, working, ctx, inBlock) ??
      workingStep(spec.family, ctx, new Set([...inBlock, working.exercise.id]))
    );
  }
  // Working (A) and focus (C): never start from a move already planned in the block.
  return workingStep(spec.family, ctx, inBlock);
}

/** The goal's own slot, filled from its path. */
function goalPick({ exercise, step }: NonNullable<GoalLead["move"]>): SlotPick {
  return {
    spec: { id: LEAD_SLOT, label: exercise.name, family: "", pattern: exercise.pattern },
    member: { exercise, rank: 0 },
    ...(step === "below" ? { goalStep: step } : {}),
  };
}

type Lead = "skill" | "area";

/** Sets as in the seed days: a skill day's first slot 5, an area day's first slot 4, the rest 3. */
const LEAD_SETS: Record<Lead, number> = { skill: 5, area: 4 };
const OTHER_SETS = 3;

/**
 * Reps are the planner's own tier-standard reps for this athlete and move
 * (`applySkillDose`, target RIR 2 like every seed slot), so the stored day
 * is what the session will prescribe. Nothing here sets a training load.
 */
function doseFor(exercise: SeedExercise, ctx: StepContext, lead: Lead | undefined): TemplateSlot["dose"] {
  const sets = lead ? LEAD_SETS[lead] : OTHER_SETS;
  // With a plan level set, dose as the planner will once that level is declared on the move.
  const memory = memoryAtLevel(ctx.memories[exercise.id], exercise, ctx.level, new Date());
  return applySkillDoseForContext(
    { sets, reps: 8, targetRir: 2, addedLoadKg: 0 },
    exercise,
    memory,
    ctx,
  ).dose;
}

/** One light care move for a joint with history, from its prehab list; none if nothing fits. */
function careSlot(area: AreaKind, ctx: StepContext, dayId: string, used: ReadonlySet<string>): TemplateSlot | undefined {
  for (const entry of ctx.jointHistory.filter((item) => CARE_JOINTS[area].includes(item.joint))) {
    const move = prehabFor([entry], LIBRARY_CATALOGUE, ctx.equipment).find(
      (item) => !ctx.excluded.includes(item.id) && !used.has(item.id),
    );
    if (move) {
      return careSlotFor(move, `${dayId}_care`, `${JOINT_LABEL[entry.joint]} care`);
    }
  }
  return undefined;
}

/** The goal's ladder first, or on day C a gap in recent training. */
function orderedSpecs(
  input: BlockInput,
  emphasis: BlockEmphasis,
  path: GoalLead | undefined,
): { ordered: LadderSlotSpec[]; area: AreaKind } {
  const { specs, lead, area } = recipeFor(input, path);
  const usableLead = lead && usableMembers(lead.family, input.context).length ? lead : undefined;
  const first = usableLead ?? (emphasis === "focus" && !path ? focusLadder(specs, input.context) : undefined);
  return { ordered: first ? [first, ...specs.filter((spec) => spec !== first)] : specs, area };
}

/** One move per ladder, never the same move twice in a day; ladders with nothing usable are left out. */
function pickMoves(
  ordered: readonly LadderSlotSpec[],
  emphasis: BlockEmphasis,
  ctx: StepContext,
  inBlock: ReadonlySet<string>,
  first: readonly SlotPick[] = [],
): SlotPick[] {
  const inDay = new Set(first.map(({ member }) => member.exercise.id));
  const picks: SlotPick[] = [...first];
  for (const spec of ordered) {
    const member = pickFor(spec, emphasis, ctx, { day: inDay, block: inBlock });
    if (member) {
      inDay.add(member.exercise.id);
      picks.push({ spec, member });
    }
  }
  return picks;
}

/** A goal's own slot keeps its move: variety rules must not trade it for another skill (#443). */
function goalSlotFields(
  { member }: SlotPick,
  target: string,
): Pick<TemplateSlot, "label" | "goalId" | "allowConsecutiveRepeat"> {
  return {
    label: goalSlotLabel(target, member.exercise.id),
    goalId: target,
    allowConsecutiveRepeat: true,
  };
}

function toSlots(
  picks: readonly SlotPick[],
  dayId: string,
  lead: Lead,
  { context: ctx, target }: Pick<BlockInput, "context" | "target">,
): TemplateSlot[] {
  return picks.map((pick, position) => {
    const { spec, member } = pick;
    return {
      id: `${dayId}_${spec.id}`,
      label: spec.label,
      ...(target && spec.id === LEAD_SLOT ? goalSlotFields(pick, target) : {}),
      ...(pick.goalStep ? { goalStep: pick.goalStep } : {}),
      exerciseId: member.exercise.id,
      generatedExerciseId: member.exercise.id,
      pattern: member.exercise.pattern,
      dose: doseFor(member.exercise, ctx, position === 0 ? lead : undefined),
      restSeconds: resolveExerciseTiming(member.exercise).defaultRestSeconds,
      pinned: false,
    };
  });
}

/** The fewest sets a trimmed later slot keeps: the seed Full body day ends on a 2-set slot. */
const TRIMMED_SETS = 2;
/** The fewest sets the first slot keeps: the seed Full body day leads with 3. */
const TRIMMED_LEAD_SETS = 3;

function withSets(day: SessionTemplate, index: number, sets: number): SessionTemplate {
  return {
    ...day,
    slots: day.slots.map((slot, i) => (i === index ? { ...slot, dose: { ...slot.dose, sets } } : slot)),
  };
}

/**
 * Keeps a day inside its time band. Higher tiers mean more reps and longer
 * sessions, so when a day runs over, the later slots drop to two sets, last
 * slot first, and then the first slot to three, until it fits. Pinned care
 * moves are never trimmed.
 */
function fitToBand(day: SessionTemplate): SessionTemplate {
  const maxSeconds = (day.targetMinutes?.maxMinutes ?? Number.POSITIVE_INFINITY) * 60;
  const over = (candidate: SessionTemplate): boolean => estimateSessionDuration(candidate).totalSeconds > maxSeconds;
  let fitted = day;
  for (let index = day.slots.length - 1; index >= 0 && over(fitted); index -= 1) {
    const slot = fitted.slots[index]!;
    const floor = index === 0 ? TRIMMED_LEAD_SETS : TRIMMED_SETS;
    if (!slot.pinned && slot.dose.sets > floor) {
      fitted = withSets(fitted, index, floor);
    }
  }
  return fitted;
}

/** The day's moves in slot order (a goal's step first, its support last) and the area it trains. */
function dayPicks(
  input: BlockInput,
  emphasis: BlockEmphasis,
  blockExerciseIds: ReadonlySet<string>,
): Pick<ReturnType<typeof orderedSpecs>, "area"> & { picks: SlotPick[] } {
  const path = input.target ? goalLead(input.target, emphasis, input.context) : undefined;
  const { ordered, area } = orderedSpecs(input, emphasis, path);
  const first = path?.move ? [goalPick(path.move)] : [];
  const generic = pickMoves(ordered, emphasis, input.context, blockExerciseIds, first);
  const picks = path ? withSupport(generic, supportMoves(path, input.context)) : generic;
  if (picks.length === 0) {
    throw new Error(noUsableExercisesMessage(input.kind));
  }
  return { area, picks };
}

function buildDay(
  input: BlockInput,
  placement: DayPlacement,
  blockExerciseIds: Set<string>,
): SessionTemplate {
  const { letter, blockId, dayId } = placement;
  const emphasis = EMPHASIS_BY_LETTER[letter];
  const isSkill = input.kind === "skill";
  const { area, picks } = dayPicks(input, emphasis, blockExerciseIds);
  const slots = toSlots(picks, dayId, isSkill ? "skill" : "area", input);
  const exerciseIdsInDay = new Set(picks.map(({ member }) => member.exercise.id));
  const care = careSlot(area, input.context, dayId, exerciseIdsInDay);
  for (const id of exerciseIdsInDay) {
    blockExerciseIds.add(id);
  }

  const seed = seedFor(area, isSkill ? input.target : undefined, input.context);
  const title = isSkill ? storedSkillTitle(input.target) : DAY_KIND_LABELS[input.kind];
  return fitToBand({
    id: dayId,
    name: blockDayName(title, letter),
    focus: focusOfKind(input.kind),
    kind: input.kind,
    block: { id: blockId, letter, emphasis, ...(input.target ? { targetExerciseId: input.target } : {}) },
    targetExerciseIds: input.target ? [input.target] : [...seed.targetExerciseIds],
    // Per-level lists; the level is picked from the athlete's tier in the day's target family.
    warmupByLevel: seed.warmupByLevel,
    warmupHoldSeconds: seed.warmupHoldSeconds,
    cooldownStationIds: [...seed.cooldownStationIds],
    slots: care ? [...slots, care] : slots,
    repeat: false,
    targetMinutes: seed.targetMinutes,
  });
}

/**
 * A block of 1 to 3 days for one area (or one named skill). Every day trains
 * the area's ladders; they differ only in which move is chosen: A the
 * athlete's working step, B one step easier, C the goal's ladder (or a recent
 * training gap) first using different moves from A and B where the ladder has
 * them. Continuations pass sibling *planned* ids so replenished letters keep
 * that soft variety (#344). Doses come from the library and the seed days.
 * Pure: the caller decides what to save and where to queue.
 */
export function generateBlock(input: BlockInput): SessionTemplate[] {
  const count = input.count ?? LETTERS.length;
  if (!Number.isInteger(count) || count < 1 || count > LETTERS.length) {
    throw new Error(`A block has 1 to ${LETTERS.length} days; got ${count}`);
  }
  if (input.target) {
    requireExercise(input.target);
  }
  const base = (input.newId ?? newDayId)();
  const blockExerciseIds = new Set<string>();
  return Array.from({ length: count }, (_, index) => {
    const letter = LETTERS[index]!;
    return buildDay(
      input,
      { letter, blockId: `blk_${base}`, dayId: generatedDayId(base, letter) },
      blockExerciseIds,
    );
  });
}

export interface ContinuationInput {
  finished: SessionTemplate;
  context: StepContext;
  newId?: () => string;
  /**
   * Planned exercise ids already spoken for in this block (finished day +
   * siblings still on the queue). Softly avoided when picking the new day (#344).
   */
  blockPlannedExerciseIds?: ReadonlySet<string>;
}

/** Strength picks planned on a stored day (pinned care excluded), matching blockExerciseIds in buildDay. */
export function plannedExerciseIds(day: SessionTemplate): string[] {
  return day.slots.filter((slot) => !slot.pinned).map((slot) => slot.exerciseId);
}

/**
 * One day of a given letter in the same block as `finished`. Undefined when the
 * finished day is not a generated block day or no usable moves can be placed.
 */
export function generateBlockLetterDay(
  input: ContinuationInput & { letter: BlockLetter },
): SessionTemplate | undefined {
  const { finished, context, letter } = input;
  if (!finished.block || !isBlockKind(finished.kind)) {
    return undefined;
  }
  const kind = finished.kind;
  const target = explicitBlockTarget(finished);
  if (kind === "skill" && !target) {
    return undefined;
  }
  const base = (input.newId ?? newDayId)();
  try {
    return buildDay(
      { kind, target, context },
      { letter, blockId: finished.block.id, dayId: generatedDayId(base, letter) },
      new Set(input.blockPlannedExerciseIds ?? []),
    );
  } catch (error) {
    // Session close must still succeed when gear/joints leave no legal continuation.
    if (isNoUsableExercisesError(error)) {
      return undefined;
    }
    throw error;
  }
}

/**
 * Next day in the same block group after `finished`: next working/easier/focus
 * letter. Prefer `generateMissingBlockDays` when the queue must keep A+B+C (#287).
 */
export function generateContinuationDay(input: ContinuationInput): SessionTemplate | undefined {
  if (!input.finished.block) {
    return undefined;
  }
  return generateBlockLetterDay({
    ...input,
    letter: nextBlockLetter(input.finished.block.letter),
  });
}

/**
 * Days still needed so this block has A, B and C on the queue (#287).
 * `presentLetters` are letters already queued for this block; those are skipped.
 */
export function generateMissingBlockDays(
  input: ContinuationInput & { presentLetters: readonly BlockLetter[] },
): SessionTemplate[] {
  if (!input.finished.block || !isBlockKind(input.finished.kind)) {
    return [];
  }
  const present = new Set<BlockLetter>(input.presentLetters);
  const used = new Set(input.blockPlannedExerciseIds ?? []);
  const created: SessionTemplate[] = [];
  let n = 0;
  for (const letter of BLOCK_LETTERS) {
    if (present.has(letter)) {
      continue;
    }
    const day = generateBlockLetterDay({
      ...input,
      letter,
      blockPlannedExerciseIds: used,
      newId: input.newId ? () => `${input.newId!()}${n}` : undefined,
    });
    n += 1;
    if (day) {
      created.push(day);
      present.add(letter);
      for (const id of plannedExerciseIds(day)) {
        used.add(id);
      }
    }
  }
  return created;
}
