import type { EquipmentId, JointHistoryEntry } from "./program";
import type { ExercisePrescription } from "./prescription";

export type { ExercisePrescription } from "./prescription";

export type MuscleRole = "primary" | "secondary" | "stabilizer";

export type MuscleGroup =
  | "abdominals"
  | "abductors"
  | "adductors"
  | "biceps"
  | "calves"
  | "chest"
  | "forearms"
  | "glutes"
  | "hamstrings"
  | "lats"
  | "lower back"
  | "middle back"
  | "neck"
  | "quadriceps"
  | "shoulders"
  | "traps"
  | "triceps";

export type Pattern =
  | "horizontal_push"
  | "vertical_push"
  | "horizontal_pull"
  | "vertical_pull"
  | "squat"
  | "hinge"
  | "core_compression"
  | "core_anti_extension"
  | "skill"
  | "conditioning"
  | "mobility";

export type ExerciseType = "dynamic" | "isometric" | "eccentric";
/** How `dose.reps` is interpreted: counted reps vs hold seconds. */
export type EffortKind = "reps" | "hold";
/** Athlete level for a single exercise (rep/hold standards). */
export type SkillTier =
  | "novice"
  | "beginner"
  | "intermediate"
  | "advanced"
  | "elite";
/**
 * Where an exercise's tier band comes from (#262). `none`: not a max-rep test
 * (plyometrics, loaded kit, drills); tiers do not apply and there are no standards.
 */
export type StandardsSourceKind =
  | "seed"
  | "endura"
  | "coaching"
  | "sourced"
  | "derived"
  /** A family band (#262): every ordinary member of the family shares one band. */
  | "family"
  | "generic"
  /** A tierless skill-path move given the previous level's band (#262, user decision 8). */
  | "path_previous"
  | "none";

export interface StandardsSource {
  kind: StandardsSourceKind;
  /** Short Library label, e.g. "Endura push-up men 20–29" or "Derived from sit-up". */
  label: string;
}
/** Difficulty of a movement (a move is never "novice"). */
export type Difficulty = Exclude<SkillTier, "novice">;
export type SleepQuality = "good" | "fair" | "poor";
export type FailRegion = "start" | "mid" | "end";
export type StopReason =
  | "completed"
  | "technical_failure"
  | "muscular_failure"
  | "pain"
  | "skipped";

export interface MuscleEntry {
  group: MuscleGroup;
  muscle?: string;
  role: MuscleRole;
}

export interface ExerciseTiming {
  effort: EffortKind;
  /** Wall-clock seconds per counted rep (ignored when effort is hold). */
  secondsPerRep: number;
  /** Literature-default rest when a slot does not override. */
  defaultRestSeconds: number;
}

/** Max clean reps (or hold seconds) associated with each skill tier. */
export interface ExerciseStandards {
  novice: number;
  beginner: number;
  intermediate: number;
  advanced: number;
  elite: number;
}

export interface Exercise {
  id: string;
  name: string;
  pattern: Pattern;
  type: ExerciseType;
  muscles: MuscleEntry[];
  easierId?: string;
  harderId?: string;
  /** Curated loaded twin for session Add weight (#251); unweighted → weighted. */
  weightedId?: string;
  joints: string[];
  /** Optional; resolved via `resolveExerciseTiming` when absent. */
  effort?: EffortKind;
  secondsPerRep?: number;
  defaultRestSeconds?: number;
  /** Literature-inspired rep/hold floors per tier. */
  standards?: ExerciseStandards;
  /** Where `standards` come from, or `none` for moves tiers do not apply to (#262). */
  standardsSource?: StandardsSource;
  /**
   * Pre-parsed dose from description (rounds × amount, total or per side).
   * Warm-up expands it; work clamps tier-standard picks into the band.
   */
  prescription?: ExercisePrescription;
}

export interface WeakLink {
  exerciseId: string;
  region: FailRegion | "";
  kind: "sticking_strength" | "stabilizer" | "mobility" | "tendon" | "skill_component";
  muscleGroups: MuscleGroup[];
  componentExerciseId: string;
  sourceNote: string;
}

/** A level inferred from harder tested family members (#112). */
export interface InferredTier {
  tier: SkillTier;
  /** Supporting exercise ids (tested, harder rungs). */
  from: string[];
  /** ISO time the tier was first inferred at this value. */
  at: string;
}

/** Ceiling on inference after a failed set on an easier rung (#112 rule 2). */
export interface FailedCap {
  tier: SkillTier;
  /** The exercise whose failed set set the cap. */
  from: string;
  at: string;
}

/** What was done in the last normal session of a move; light and deload days leave it as it was (#459). */
export interface LastSession {
  /** Reps of each set that was worked. */
  reps: number[];
  /** Every planned set was done and met the plan. */
  metPlan: boolean;
  at: string;
  /** Reps of the session before this one, when that one met its plan (#462). */
  before?: number[];
}

export interface ExerciseMemory {
  exerciseId: string;
  sessionsAtStandard: number;
  sessionsBelowFloor: number;
  lastAddedLoadKg: number;
  weakLinkSessionsRemaining: number;
  /** Cached effective tier (derived by refreshSkillTier); never write directly. */
  skillTier?: SkillTier;
  /** The athlete's own Library pick: tested evidence (#112). */
  declaredTier?: SkillTier;
  /** Best clean completed reps / hold seconds logged. */
  bestReps?: number;
  /** The next target of a rep move starts from here (#459). */
  last?: LastSession;
  /** Rolling mean duration of logged rep sets (seconds). */
  avgSetDurationSeconds?: number;
  /** How many set durations feed `avgSetDurationSeconds`. */
  setDurationSampleCount?: number;
  /** ISO time of the athlete's last Library pick. */
  declaredAt?: string;
  /** Highest tier proven by logged reps against standards (tested). */
  loggedTier?: SkillTier;
  /** ISO time of the last logged set on this move. */
  lastSessionAt?: string;
  /** Derived by `inferTiers`; never set by hand. */
  inferred?: InferredTier;
  /** Ceilings on inference from failed sets on easier rungs, one per failing exercise (#112 rule 2). */
  failedCaps?: FailedCap[];
  /** Dose default from the plan level; never evidence. */
  planTier?: SkillTier;
  /** Progress on a guarded skill step (#447). Once set, it alone decides the level and when to move on. */
  rung?: RungProgress;
}

/** How an athlete is doing on one step of a guarded skill, from its logged sessions (#447). */
export interface RungProgress {
  /** The level the dose comes from; results raise and lower it. */
  level: SkillTier;
  /** Good sessions in a row at this level. */
  good: number;
  /** Good sessions at the intermediate dose or more since the last poor one. */
  proven: number;
  /** Poor sessions in a row. */
  poor: number;
  /** Counted sessions since `startedAt`. */
  sessions: number;
  startedAt: string;
  lastAt: string;
  /** Longest hold or most reps since `startedAt`, and when. */
  best: number;
  bestAt: string;
  /** Has held it at the intermediate level in a session that was not poor, so the athlete belongs on it. */
  reached?: true;
  /** The level that last proved too hard. */
  tooHard?: { level: SkillTier; at: string };
  /** Too hard for now: when the athlete went back to the step below. */
  steppedBack?: string;
}

export interface Readiness {
  sleepQuality?: SleepQuality;
  restingHrBpm?: number;
  restingHrMedian14d?: number;
  highHrMorningCount?: number;
  rmssdBelowBand?: boolean;
  yesterdayWiped?: boolean;
  painJoints: string[];
}

export interface Dose {
  sets: number;
  reps: number;
  targetRir: number;
  addedLoadKg: number;
}

export interface ResolveInput {
  exercise: Exercise;
  memory: ExerciseMemory;
  readiness: Readiness;
  dose: Dose;
  pinned: boolean;
  weakLinks: WeakLink[];
  lastFailRegion?: FailRegion;
  graph: Record<string, Exercise>;
  /**
   * Full memory map so advance can dose the harder move from its own evidence
   * (PB / tier), not an empty starter (#342).
   */
  memories?: Readonly<Record<string, ExerciseMemory>>;
  /** Manual deload week: light-day dose, no progression advance. */
  deloadActive?: boolean;
  /**
   * Gear the athlete owns. When set, advance / pain / stall picks only moves
   * that need no missing gear (#285 — filter before selection).
   */
  equipment?: readonly EquipmentId[];
  /** Exercise ids the athlete never wants; blocked from advance targets. */
  excluded?: readonly string[];
  /** Past joint injuries; avoid-moves are blocked from advance targets. */
  jointHistory?: readonly JointHistoryEntry[];
  /**
   * Plan level when the athlete set one (#373 easier-step athlete tier).
   * Unset means dose from results / move evidence only.
   */
  planLevel?: SkillTier;
  /** Moves a pain swap may pick from; defaults to the whole graph (#446). */
  painSwapPool?: readonly Exercise[];
  /** Moves already given today; a pain swap does not repeat them. */
  usedToday?: ReadonlySet<string>;
}

export type RuleId =
  | "pain"
  | "joint_history"
  | "equipment"
  | "excluded"
  | "pin"
  | "light_day"
  | "deload"
  | "skill_dose"
  | "advance"
  | "stall_weak_link"
  | "stall_regress"
  | "hold"
  /** Later slot would have repeated a move already used today; swapped. */
  | "same_day_duplicate"
  /** C-day move would have repeated a sibling's resolved exercise; rotated. */
  | "block_variety"
  /** Every work move was already logged; one slot swapped to a never-logged move. */
  | "new_exercise";

export interface ResolveResult {
  exerciseId: string;
  dose: Dose;
  ruleIds: RuleId[];
  reason: string;
  insertedWeakLinkExerciseId?: string;
  /** Set when the move loads a sore joint and nothing suitable replaces it: do not train it (#446). */
  leftOut?: true;
}
