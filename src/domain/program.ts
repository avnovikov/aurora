import type { PaletteKey } from "../brand/palettes";
import type { Dose, Pattern } from "./types";

export type SessionFocus =
  | "legs"
  | "upper"
  | "abs"
  | "bars"
  | "full_body"
  | "skill"
  | "mobility"
  | "joint_care";

/** What a plan day is for, in the words the athlete uses. */
export type DayKind =
  | "upper"
  | "lower"
  | "core"
  | "full"
  | "skill"
  | "mobility"
  | "joint_care";

/** Which day of a generated block this is, and how it differs from the others. */
/** A: working step; B: easier; C: explicit goal or a training gap. */
export type BlockEmphasis = "working" | "easier" | "focus";

export interface BlockInfo {
  /** Shared by every day generated together. */
  id: string;
  letter: "A" | "B" | "C";
  emphasis: BlockEmphasis;
  /** A deliberate goal, distinct from the template's default warm-up targets. */
  targetExerciseId?: string;
}

export interface TemplateSlot {
  id: string;
  label: string;
  exerciseId: string;
  /** Original block pick; unlike exerciseId this does not change on a saved swap. */
  generatedExerciseId?: string;
  pattern: Pattern;
  dose: Dose;
  restSeconds: number;
  pinned: boolean;
  /**
   * If true, this slot may keep the same exercise when the same zone
   * runs back-to-back (e.g. Legs squat). All other slots rotate.
   */
  allowConsecutiveRepeat?: boolean;
  /** The goal move this slot works toward; its label follows the move really given (#443). */
  goalId?: string;
  /** Holds this slot: it repeats the step below, supports the goal, or was picked by hand, and never advances (#443). */
  goalStep?: "below";
}

export interface SessionDurationTarget {
  minMinutes: number;
  maxMinutes: number;
}

/** Warm-up level: the athlete's tier in the session's target family, in three bands. */
export type WarmupLevel = "beginner" | "intermediate" | "advanced";

/** Warm-up station ids per level (Mobility repeats one list). */
export type WarmupLists = Readonly<Record<WarmupLevel, readonly string[]>>;

export interface SessionTemplate {
  id: string;
  name: string;
  focus: SessionFocus;
  /** North-star hard skills (e.g. freestanding_hs, pistol_squat) */
  targetExerciseIds: string[];
  /**
   * Warm-up stations per level, each in RAMP order (see `WARMUP_STATIONS`).
   * The level comes from the athlete's tier in the target family (`warmupLevelFor`).
   */
  warmupByLevel: WarmupLists;
  /** Optional cool-down stretches offered after the work (may be empty). */
  cooldownStationIds: string[];
  /** Per-template warm-up hold overrides (seconds) by station id. */
  warmupHoldSeconds?: Readonly<Record<string, number>>;
  slots: TemplateSlot[];
  /** Set on generated days (seed days map from `focus`); see `dayTitle`. */
  kind?: DayKind;
  /** Set on days generated as part of a block. */
  block?: BlockInfo;
  /** If true, completing re-appends this template to the queue tail */
  repeat: boolean;
  /** Planned wall-clock band for this session (warmup + work + rests). */
  targetMinutes?: SessionDurationTarget;
}

export interface PlanQueue {
  items: string[];
}

/** Every gear id, in Settings order. Bench (chair, box, step) and wall are always available. */
export const EQUIPMENT_IDS = [
  "body",
  "bar",
  "rings",
  "parallettes",
  "dumbbell",
  "kettlebell",
  "band",
  "partner",
  "suspension",
  "towel",
  "sliders",
  "dip_bars",
  "stick",
  "ab_wheel",
  "adjustable_bench",
  "vertical_pole",
  "leg_press",
] as const;

export type EquipmentId = (typeof EQUIPMENT_IDS)[number];

export function isEquipmentId(value: unknown): value is EquipmentId {
  return typeof value === "string" && (EQUIPMENT_IDS as readonly string[]).includes(value);
}

/**
 * Gear a move needs. `requires` must all be owned ([] = bodyweight), unless
 * every item of one `orRequires` set is owned instead.
 */
export interface GearNeeds {
  requires?: readonly EquipmentId[];
  orRequires?: ReadonlyArray<readonly EquipmentId[]>;
}

export type JointId =
  | "shoulder"
  | "elbow"
  | "wrist"
  | "hip"
  | "knee"
  | "ankle"
  | "lumbar";
export type JointSide = "left" | "right" | "both";
export type InjuryKind = "dislocation" | "ligament" | "surgery" | "other";

/** A past injury the planner must respect (asked once at setup). */
export interface JointHistoryEntry {
  joint: JointId;
  side: JointSide;
  kind: InjuryKind;
}

export interface UserProfile {
  bodyweightKg: number;
  equipment: EquipmentId[];
  voiceMuted: boolean;
  /** Past joint injuries; empty means none declared. */
  jointHistory: JointHistoryEntry[];
  /** First-run setup (joint history question) has been answered. */
  setupDone: boolean;
  /** Colour palette chosen in Settings; see src/brand/palettes.ts. */
  palette: PaletteKey;
  /** The weight the athlete owns (dumbbell, kettlebell, vest): what "Add weight" puts on in a session. */
  addWeightKg: number;
  /** Pulse sitting still. Used for morning readiness; Polar zones ignore it. */
  restingHeartRateBpm: number;
  /** Highest pulse the athlete reaches. Polar zones are percents of this max. */
  maxHeartRateBpm: number;
}

/** How the whole session felt. Legacy history may still store `"failed"`. */
export type SessionEvaluation = "easy" | "on_target" | "difficult" | "wiped";
/** Stored value before the difficult rename; normalize on read. */
export type LegacySessionEvaluation = SessionEvaluation | "failed";

/** Per-set row stored on a finished session (History tab / Progress drill-in). */
export interface HistorySetRecord {
  exerciseId: string;
  setIndex: number;
  prescribedReps: number;
  completedReps: number;
  loggedAt: string;
  stopReason: string;
  /** Mean strap bpm for this set; absent when no samples. */
  averageBpm?: number;
}

/** Session strap payload on history (see session-pulse-history design). */
export interface HistoryPulseSeriesPoint {
  t: number;
  bpm: number;
}

export interface HistoryPulseExerciseAverage {
  exerciseId: string;
  averageBpm: number;
  sampleCount: number;
}

export interface HistoryPulse {
  series: HistoryPulseSeriesPoint[];
  byExercise: HistoryPulseExerciseAverage[];
}

export interface HistoryEntry {
  id: string;
  completedAt: string;
  templateId: string;
  templateName: string;
  /** Retained after the completed template leaves the queue and is pruned. */
  block?: Pick<BlockInfo, "id" | "letter">;
  evaluation: SessionEvaluation;
  setCount: number;
  exerciseIds: string[];
  /** `prescribedReps` is the plan's own target; older sessions stored the athlete's edits there (#459). */
  keepsPlan?: true;
  /** Set log from the session; absent on legacy history rows. */
  sets?: HistorySetRecord[];
  /** Strap timeseries + per-exercise averages; absent when no samples. */
  pulse?: HistoryPulse;
}
