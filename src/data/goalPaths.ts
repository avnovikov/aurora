import { SKILL_PROGRESSIONS } from "./ntc/skillProgressions";

/**
 * The way to each elite skill, step by step (#443). A skill day trains the
 * athlete's current step on the path (`plan/goalRung.ts`), never a later one.
 * No doses live here: they come from each move's own standards.
 *
 * Order: the Overcoming Gravity 2 charts (Steven Low), and coaching pages
 * where the charts are silent. Evidence and open questions are in
 * docs/superpowers/specs/2026-12-26-elite-goal-paths-design.md.
 */
export interface GoalPath {
  /** Skills this path leads to. Each comes after the last rung, unless it is a rung itself. */
  goalIds: readonly string[];
  /** Easiest first. */
  rungs: readonly string[];
  /** Moves to own before starting a rung (or a goal), by that rung's id. */
  requires?: Readonly<Record<string, readonly string[]>>;
  /** First rung specific to the skill: from here up, a step is kept until it is really owned (#447, #451). */
  guardedFrom?: string;
  /** Accessory moves for a day aimed at this goal. */
  support: readonly string[];
  /** high: the charts give the order; medium: coaching pages agree; low: not validated. */
  confidence: "high" | "medium" | "low";
  sources: readonly string[];
}

const OG2 = "https://stevenlow.org/wp-content/uploads/2017/02/OG2ChartsPrint.pdf";

export const GOAL_PATHS: readonly GoalPath[] = [
  {
    goalIds: ["hf_33", "hf_34"], // Straddle and Full Planche
    rungs: [
      "hf_129", // Crow Pose
      "ntc_straight_arm_frog_stand",
      "hf_32", // Tuck Planche
      "ntc_advanced_tuck_planche",
      "hf_33",
      "ntc_half_lay_planche",
      "hf_34",
    ],
    guardedFrom: "hf_129",
    support: ["hf_31", "hf_9"], // Planche Lean, Pseudo Planche Push-Up
    confidence: "high",
    sources: [OG2, "https://fitnessvolt.com/calisthenics/planche/", "https://fitloop.app/skills/planche"],
  },
  {
    goalIds: ["hf_35"], // Planche Push-Up
    rungs: ["ntc_tuck_planche_push_up", "ntc_advanced_tuck_planche_push_up", "ntc_straddle_planche_push_up"],
    requires: { ntc_tuck_planche_push_up: ["hf_32"] },
    guardedFrom: "ntc_tuck_planche_push_up",
    support: ["hf_9", "hf_31"],
    confidence: "high",
    sources: [OG2, "https://www.simple-calisthenics.com/blog/planche-progression"],
  },
  {
    goalIds: ["hf_16"], // Maltese Push-Up
    rungs: [],
    requires: { hf_16: ["hf_34"] },
    support: ["hf_9", "hf_31"],
    confidence: "low",
    sources: [OG2],
  },
  {
    goalIds: ["hf_131"], // Maltese Cross
    rungs: [],
    requires: { hf_131: ["hf_34", "hf_130"] },
    support: ["hf_31"],
    confidence: "low",
    sources: [OG2],
  },
  {
    goalIds: ["hf_58"], // Full Front Lever
    rungs: [
      "scapular_pull",
      "pullup",
      "hf_57", // Tuck Front Lever
      "ntc_advanced_tuck_front_lever",
      "ntc_straddle_front_lever",
      "ntc_half_lay_front_lever",
      "hf_58",
    ],
    guardedFrom: "hf_57",
    support: ["hollow_hold", "scapular_pull"],
    confidence: "high",
    sources: [OG2, "https://fitloop.app/skills/front-lever", "https://fitnessvolt.com/front-lever-guide/"],
  },
  {
    goalIds: ["hf_59", "wger_1252"], // Front Lever Row, Front lever pull-up
    rungs: ["ntc_tuck_front_lever_row", "ntc_advanced_tuck_front_lever_row", "ntc_straddle_front_lever_row"],
    requires: { ntc_tuck_front_lever_row: ["hf_57"] },
    guardedFrom: "ntc_tuck_front_lever_row",
    support: ["hollow_hold", "scapular_pull"],
    confidence: "high",
    sources: [OG2],
  },
  {
    goalIds: ["hf_62", "wger_1742"], // Full Back Lever, Back Lever
    rungs: [
      "hf_153", // German Hang
      "hf_60", // Skin the Cat
      "hf_61", // Tuck Back Lever
      "ntc_advanced_tuck_back_lever",
      "ntc_straddle_back_lever",
    ],
    guardedFrom: "hf_153",
    support: ["pullup"],
    confidence: "high",
    sources: [OG2, "https://www.calisthenics-hub.com/guides/back-lever-tutorial", "https://gymless.org/back-lever/"],
  },
  {
    goalIds: ["hf_112"], // Human Flag
    rungs: ["ntc_tuck_human_flag", "ntc_advanced_tuck_human_flag", "ntc_straddle_human_flag"],
    requires: { ntc_tuck_human_flag: ["hf_100", "pullup"] }, // Side Plank, Pull-up
    guardedFrom: "ntc_tuck_human_flag",
    support: ["hf_19", "pullup"], // Pike Push-Up, Pull-up
    confidence: "high",
    sources: [OG2],
  },
  {
    goalIds: ["hf_130"], // Iron Cross
    rungs: [
      "hf_133", // Ring Support Hold
      "ntc_rings_turned_out_support",
      "ntc_foot_assisted_iron_cross",
    ],
    // The charts shade these as recommended before cross work.
    requires: {
      ntc_foot_assisted_iron_cross: ["hf_62", "ntc_half_lay_front_lever", "ntc_advanced_tuck_planche", "hf_137"],
    },
    guardedFrom: "ntc_rings_turned_out_support",
    support: ["hf_25", "pullup"], // Parallel Bar Dip, Pull-up
    confidence: "high",
    sources: [OG2, "https://performancemenu.com/article/403/Steven-Low", "https://calisthenai.duckdns.org/en/exercises/iron-cross"],
  },
  {
    goalIds: ["hf_132"], // Victorian Cross: no reliable path, so it trains the cross
    rungs: [],
    requires: { hf_132: ["hf_130"] },
    support: ["hf_25", "pullup"],
    confidence: "low",
    sources: [],
  },
  {
    goalIds: ["fedb_kipping_muscle_up", "hf_56", "muscle_up"], // Kipping, Ring and Bar Muscle-up
    rungs: [
      "scapular_pull",
      "pullup",
      "hf_54", // Explosive Pull-Up
      "ntc_muscle_up_negative",
    ],
    requires: { hf_54: ["hf_25"] }, // Parallel Bar Dip
    guardedFrom: "hf_54",
    support: ["hf_25"],
    confidence: "medium",
    sources: [OG2, "https://nishaana.com/blog/muscle-up-progression/", "https://www.marks.fitness/blog/how-to-do-a-muscle-up-on-rings"],
  },
  {
    goalIds: ["hf_52"], // One-Arm Pull-Up
    rungs: ["scapular_pull", "pullup", "hf_50", "ntc_one_arm_negative_pull_up"], // … Archer Pull-Up …
    guardedFrom: "hf_50",
    support: ["scapular_pull"],
    confidence: "high",
    sources: [OG2, "https://fitnessvolt.com/one-arm-pull-up/"],
  },
  {
    goalIds: ["hf_8"], // One-Arm Push-Up
    rungs: ["hf_2", "hf_4", "hf_6", "ntc_incline_one_arm_push_up"], // Standard, Diamond, Archer …
    guardedFrom: "ntc_incline_one_arm_push_up",
    support: ["hf_99"], // Forearm Plank
    confidence: "high",
    sources: [OG2],
  },
  {
    goalIds: ["hf_21", "hf_22"], // Deficit and Freestanding Handstand Push-Up
    rungs: [
      "hf_19", // Pike Push-Up
      "wger_2621", // Box Handstand Push-up
      "ntc_wall_hspu_negative",
      "hf_20", // Wall Handstand Push-Up
      "hf_21",
      "hf_22",
    ],
    guardedFrom: "ntc_wall_hspu_negative",
    support: ["wall_handstand"],
    confidence: "high",
    sources: [OG2, "https://bibleofcalisthenics.substack.com/p/wall-handstand-push-up-progression"],
  },
  {
    goalIds: ["hf_23"], // 90-Degree Handstand Push-Up
    rungs: [],
    requires: { hf_23: ["hf_22", "hf_32"] },
    support: ["hf_9", "hf_31"],
    confidence: "medium",
    sources: ["https://www.bergmovement.com/calisthenics-blog/90-degree-push-up-tutorial"],
  },
  {
    goalIds: ["hf_138"], // Tiger Bend: no reliable path, so it trains the freestanding push-up
    rungs: [],
    requires: { hf_138: ["hf_22"] },
    support: ["wall_handstand"],
    confidence: "low",
    sources: [],
  },
  {
    goalIds: ["hf_127", "hf_137"], // Press to Handstand, Straight-Arm Press
    rungs: ["ntc_wall_press_handstand_negative", "ntc_elevated_straddle_press", "hf_127", "hf_137"],
    requires: { ntc_wall_press_handstand_negative: ["wall_handstand", "wger_1847"] }, // … Straddle L-Sit
    guardedFrom: "ntc_wall_press_handstand_negative",
    support: ["hf_105"], // L-Sit
    confidence: "high",
    sources: [OG2, "https://calisthenics.com/exercise/wall-assisted-straddle-handstand-press-negative/", "https://www.matthewcm.dev/notes/press-to-handstand/"],
  },
  {
    goalIds: ["hf_136"], // Japanese Handstand: no reliable path, so it trains the handstand
    rungs: [],
    requires: { hf_136: ["freestanding_hs"] },
    support: [],
    confidence: "low",
    sources: [],
  },
  {
    goalIds: ["hf_107"], // Manna
    rungs: [
      "wger_1704", // Tuck L-sit
      "hf_105", // L-Sit
      "wger_1847", // Straddle L-Sit
      "hf_106", // V-Sit
      "ntc_high_v_sit",
    ],
    guardedFrom: "hf_106",
    support: ["hollow_hold"],
    confidence: "high",
    sources: [OG2, "https://nomagicpill.site/training/manna.html"],
  },
  {
    goalIds: ["hf_108"], // Dragon Flag
    rungs: ["hollow_hold", "hf_122", "ntc_tuck_dragon_flag", "ntc_one_leg_dragon_flag"], // … Lying Leg Raise …
    guardedFrom: "hf_122",
    support: ["hollow_hold"],
    confidence: "medium",
    sources: ["https://calisthenicsworld.org/best-calisthenics-core-exercise-dragon-flag/"],
  },
  {
    goalIds: ["hf_71"], // Dragon Squat
    rungs: ["bulgarian_split", "shrimp_squat", "pistol_squat", "ntc_elevated_dragon_squat"],
    guardedFrom: "ntc_elevated_dragon_squat",
    support: [],
    confidence: "medium",
    sources: ["https://fitnessvolt.com/dragon-squat-guide/", "https://dieringe.com/exercises/dragon-squats"],
  },
  // Not goals: the way up to a prerequisite above that has no path of its own.
  {
    goalIds: [],
    rungs: ["wger_2691", "wall_handstand", "freestanding_hs"], // Pike Hold, wall, freestanding
    support: [],
    confidence: "medium",
    sources: [OG2],
  },
  {
    goalIds: [],
    rungs: ["wger_1808", "hf_25"], // Parallel Bar Hold, Parallel Bar Dip
    support: [],
    confidence: "medium",
    sources: [OG2],
  },
];

/**
 * Steps given only on a goal path or when picked by hand. They are specific
 * and hard on the joints, so no swap, variety or area-day rule offers them.
 */
export const GOAL_PATH_ONLY: ReadonlySet<string> = new Set([
  ...SKILL_PROGRESSIONS.map((exercise) => exercise.id),
  "hf_60", // Skin the Cat
  "hf_153", // German Hang
]);

/** Every step on the way to `goalId`, the goal last. */
export function stepsTo(path: GoalPath, goalId: string): readonly string[] {
  const at = path.rungs.indexOf(goalId);
  return at >= 0 ? path.rungs.slice(0, at + 1) : [...path.rungs, goalId];
}

/** The path that leads to a move: as its goal, else as a step along the way. */
export function goalPathOf(exerciseId: string): GoalPath | undefined {
  return (
    GOAL_PATHS.find((path) => path.goalIds.includes(exerciseId)) ??
    GOAL_PATHS.find((path) => path.rungs.includes(exerciseId))
  );
}

/**
 * Every step on the way to a move, the move last, with each prerequisite's own
 * steps before the step that asks for it. A move on no path is its own only step.
 */
export function pathTo(exerciseId: string, seen: Set<string> = new Set()): string[] {
  const path = goalPathOf(exerciseId);
  const steps = path ? stepsTo(path, exerciseId) : [exerciseId];
  return steps.flatMap((step) => {
    const before = (path?.requires?.[step] ?? []).flatMap((id) => (seen.has(id) ? [] : pathTo(id, seen)));
    if (seen.has(step)) {
      return before;
    }
    seen.add(step);
    return [...before, step];
  });
}

/** True when `exerciseId` comes after `stepId` on a goal path, so it is harder whatever their tiers say. */
export function isFurtherOnPath(exerciseId: string, stepId: string): boolean {
  return exerciseId !== stepId && goalPathOf(exerciseId) !== undefined && pathTo(exerciseId).includes(stepId);
}
