import type { JointId } from "../domain/program";

/**
 * Joints a move loads enough to matter when that joint is sore (#446).
 * Used only to keep a sore joint out of a pain swap; it says nothing about
 * how much load, and it is not medical advice.
 *
 * `measured`: a study measured load at a named joint in this or a very close
 * move (`source`). Other joints of the group, and every `mechanics` group,
 * rest on which joints hold or move the body in the described exercise. When
 * in doubt a joint is listed: a missed swap costs less than a sore joint.
 */
export type LoadedJoint = JointId | "cervical";

export interface JointLoadGroup {
  readonly joints: readonly LoadedJoint[];
  readonly basis: "measured" | "mechanics";
  readonly source?: string;
  readonly ids: readonly string[];
}

const HANDSTAND_STUDY = "https://pmc.ncbi.nlm.nih.gov/articles/PMC12745452/";
const PRESS_STUDY = "https://doaj.org/article/d0c4132531b64ce2b845a9a8d84b06ee";
const DIP_STUDY = "https://pmc.ncbi.nlm.nih.gov/articles/PMC9603242/";
const RINGS_REVIEW = "https://pmc.ncbi.nlm.nih.gov/articles/PMC10059656/";
const SINGLE_LEG_STUDY = "https://pmc.ncbi.nlm.nih.gov/articles/PMC6903410/";
const PULL_UP_STUDY = "https://pmc.ncbi.nlm.nih.gov/articles/PMC4916995/";
const PUSH_UP_STUDY = "https://pubmed.ncbi.nlm.nih.gov/16540847/";

export const JOINT_LOAD_GROUPS: readonly JointLoadGroup[] = [
  // Straight-arm and hand-balance skills
  {
    joints: ["shoulder", "elbow", "wrist"],
    basis: "measured",
    source: HANDSTAND_STUDY,
    ids: ["hf_136", "wall_handstand", "freestanding_hs", "ntc_chest_to_wall_handstand"],
  },
  { joints: ["shoulder", "elbow", "wrist"], basis: "mechanics", ids: ["hf_19", "hf_21", "hf_22", "hf_138", "wger_2621", "wger_2691"] },
  { joints: ["shoulder", "elbow", "wrist", "cervical"], basis: "mechanics", ids: ["hf_20"] },
  { joints: ["shoulder", "elbow", "wrist", "lumbar"], basis: "mechanics", ids: ["hf_23"] },
  {
    joints: ["shoulder", "elbow", "wrist", "hip"],
    basis: "measured",
    source: PRESS_STUDY,
    ids: ["hf_127", "hf_137", "ntc_wall_press_handstand_negative", "ntc_elevated_straddle_press"],
  },
  { joints: ["shoulder", "elbow", "wrist"], basis: "mechanics", ids: ["hf_129", "hf_133", "hf_153"] },
  {
    // Planches: the straight body is held level from the hands, so the trunk works as in a plank.
    joints: ["shoulder", "elbow", "wrist", "lumbar"],
    basis: "mechanics",
    ids: [
      "hf_16", "hf_31", "hf_32", "hf_33", "hf_34", "hf_35", "hf_128",
      "ntc_half_lay_planche", "ntc_advanced_tuck_planche", "ntc_tuck_planche_push_up",
      "ntc_advanced_tuck_planche_push_up", "ntc_straddle_planche_push_up",
    ],
  },
  { joints: ["shoulder", "elbow", "wrist"], basis: "measured", source: RINGS_REVIEW, ids: ["hf_130"] },
  { joints: ["shoulder", "elbow", "wrist", "lumbar"], basis: "measured", source: RINGS_REVIEW, ids: ["hf_131", "hf_132"] },
  {
    joints: ["shoulder", "elbow", "wrist", "lumbar"],
    basis: "mechanics",
    ids: ["hf_112", "ntc_straddle_human_flag", "ntc_tuck_human_flag", "ntc_advanced_tuck_human_flag"],
  },

  // Levers and pulls
  {
    joints: ["shoulder", "elbow", "lumbar"],
    basis: "mechanics",
    ids: [
      "hf_57", "hf_58", "hf_59", "hf_61", "hf_62", "hf_66", "wger_1252", "wger_1742",
      "ntc_half_lay_front_lever", "ntc_straddle_front_lever_row", "ntc_advanced_tuck_front_lever",
      "ntc_straddle_front_lever", "ntc_tuck_front_lever_row", "ntc_advanced_tuck_front_lever_row",
      "ntc_advanced_tuck_back_lever", "ntc_straddle_back_lever", "fedb_gironda_sternum_chins", "wger_2533",
    ],
  },
  {
    joints: ["shoulder", "elbow"],
    basis: "measured",
    source: PULL_UP_STUDY,
    ids: ["hf_44", "hf_45", "hf_46", "hf_47"],
  },
  {
    joints: ["shoulder", "elbow"],
    basis: "mechanics",
    ids: [
      "hf_48", "hf_50", "hf_51", "hf_54", "hf_63", "scapular_pull",
      "fedb_mixed_grip_chin", "fedb_side_to_side_chins", "wger_1282", "wger_1537", "wger_1738",
      "wger_2730", "wger_2731",
    ],
  },
  {
    joints: ["shoulder", "elbow"],
    basis: "mechanics",
    ids: [
      "hf_39", "hf_40", "hf_41", "hf_42", "hf_60", "hf_65", "hf_67", "wger_1608", "wger_1101", "wger_2678",
      "wger_674", "wger_959", "fedb_bodyweight_mid_row", "fedb_suspended_row",
    ],
  },
  {
    // One hand, a towel, a turnover or a long hang puts the grip and wrist to work too.
    joints: ["shoulder", "elbow", "wrist"],
    basis: "mechanics",
    ids: [
      "hf_52", "hf_53", "hf_56", "hf_64", "fedb_kipping_muscle_up", "fedb_one_handed_hang",
      "ntc_one_arm_negative_pull_up", "wger_2690", "wger_2732",
    ],
  },
  { joints: ["shoulder", "elbow", "hip", "lumbar"], basis: "mechanics", ids: ["hf_49"] },
  { joints: ["shoulder", "elbow", "knee", "ankle"], basis: "mechanics", ids: ["wger_2748"] },

  // Dips and supports
  {
    joints: ["shoulder", "elbow", "wrist"],
    basis: "measured",
    source: DIP_STUDY,
    ids: ["hf_24", "hf_25", "hf_29", "wger_1774", "wger_2706", "wger_197"],
  },
  { joints: ["shoulder", "elbow", "wrist"], basis: "mechanics", ids: ["hf_26", "hf_27", "hf_28", "wger_1000", "wger_1808", "wger_2694"] },
  { joints: ["shoulder", "elbow", "wrist", "hip", "lumbar"], basis: "mechanics", ids: ["hf_30"] },

  // Push-ups and presses on the hands
  {
    joints: ["shoulder", "elbow", "wrist"],
    basis: "mechanics",
    ids: [
      "hf_1", "hf_2", "hf_3", "hf_4", "hf_5", "hf_6", "hf_7", "hf_11", "hf_15",
      "fedb_clock_push_up", "fedb_incline_push_up", "fedb_incline_push_up_close_grip",
      "fedb_incline_push_up_medium", "fedb_incline_push_up_reverse_grip", "fedb_incline_push_up_wide",
      "fedb_push_up_wide", "fedb_push_ups_close_triceps_position", "fedb_push_ups_with_feet_elevated",
      "fedb_pushups_close_and_wide_hand_positions", "fedb_suspended_push_up", "fedb_body_tricep_press",
      "wger_1086", "wger_1777", "wger_1217", "wger_1716", "wger_2530", "wger_583", "wger_2684",
      "wger_2764", "wger_2679", "wger_1090",
    ],
  },
  {
    joints: ["shoulder", "elbow", "wrist", "lumbar"],
    basis: "measured",
    source: PUSH_UP_STUDY,
    ids: ["hf_8", "hf_17", "fedb_plyo_push_up"],
  },
  {
    // A lean, a twist, a bend of the back or added weight: the trunk works harder than in a plain push-up.
    joints: ["shoulder", "elbow", "wrist", "lumbar"],
    basis: "mechanics",
    ids: ["hf_9", "hf_10", "hf_14", "hf_18", "ntc_incline_one_arm_push_up", "wger_985", "wger_1209", "wger_1902", "fedb_body_up"],
  },
  { joints: ["shoulder", "elbow", "wrist", "hip", "lumbar"], basis: "mechanics", ids: ["hf_13", "wger_490", "fedb_alternating_renegade_row"] },

  // Planks and rollouts
  {
    joints: ["shoulder", "elbow", "wrist", "lumbar"],
    basis: "mechanics",
    ids: ["hf_113", "hf_124", "wger_1573", "wger_1246", "wger_1406", "wger_1766", "wger_312", "fedb_suspended_fallout", "ntc_lateral_plank_walk"],
  },
  { joints: ["shoulder", "elbow", "lumbar"], basis: "mechanics", ids: ["hf_99", "hf_125"] },
  { joints: ["shoulder", "elbow", "hip", "lumbar"], basis: "mechanics", ids: ["fedb_butt_ups", "ntc_plank_hip_dips", "ntc_spiderman_plank"] },
  { joints: ["shoulder", "elbow", "wrist", "hip", "lumbar"], basis: "mechanics", ids: ["hf_100", "hf_101", "wger_1288", "wger_1410", "wger_500", "wger_260"] },
  { joints: ["shoulder", "wrist", "hip", "lumbar"], basis: "mechanics", ids: ["hf_121", "wger_1475", "fedb_suspended_reverse_crunch"] },
  { joints: ["shoulder", "wrist", "hip", "knee", "lumbar"], basis: "mechanics", ids: ["wger_1911", "wger_1910"] },
  { joints: ["shoulder", "elbow", "wrist", "hip", "knee", "lumbar"], basis: "mechanics", ids: ["fedb_spider_crawl"] },
  {
    // Crawls and jumps from the hands: the feet push off or land too.
    joints: ["shoulder", "elbow", "wrist", "hip", "knee", "ankle", "lumbar"],
    basis: "mechanics",
    ids: ["hf_142", "hf_143", "wger_57", "wger_1286", "ntc_squat_thrust", "ntc_plank_jacks"],
  },
  { joints: ["shoulder", "elbow", "hip", "knee", "lumbar"], basis: "mechanics", ids: ["wger_1605"] },

  // Trunk work off the hands
  {
    joints: ["lumbar"],
    basis: "mechanics",
    ids: [
      "hf_114", "fedb_stomach_vacuum", "wger_1828", "wger_1827", "wger_1287", "wger_1426", "wger_171",
      "wger_174", "wger_576", "wger_1478", "wger_1933", "fedb_alternate_heel_touchers", "fedb_cross_body_crunch",
      "fedb_crunches", "fedb_elbow_to_knee", "fedb_oblique_crunches", "fedb_oblique_crunches_on_the_floor",
    ],
  },
  { joints: ["lumbar", "shoulder"], basis: "mechanics", ids: ["fedb_crunch_hands_overhead"] },
  {
    joints: ["lumbar", "hip"],
    basis: "mechanics",
    ids: [
      "hf_115", "hf_119", "hf_120", "hf_122", "dead_bug", "fedb_scissor_kick", "wger_1909", "wger_1425",
      "fedb_air_bike", "fedb_bent_knee_hip_raise", "fedb_bottoms_up", "fedb_3_4_sit_up", "fedb_frog_sit_ups",
      "fedb_janda_sit_up", "fedb_sit_up", "fedb_toe_touchers", "fedb_tuck_crunch", "wger_1476", "wger_1479",
      "fedb_flat_bench_leg_pull_in", "fedb_flat_bench_lying_leg_raise", "fedb_leg_pull_in", "wger_1889",
      "fedb_flutter_kicks",
    ],
  },
  {
    joints: ["lumbar", "hip", "shoulder"],
    basis: "mechanics",
    ids: ["hf_103", "hf_117", "hf_118", "hollow_hold", "fedb_cocoons", "fedb_jackknife_sit_up", "wger_1455", "wger_1210"],
  },
  { joints: ["lumbar", "hip", "shoulder", "elbow"], basis: "mechanics", ids: ["fedb_side_jackknife"] },
  { joints: ["lumbar", "hip", "shoulder", "wrist"], basis: "mechanics", ids: ["wger_1477", "wger_1105", "hf_123", "fedb_seated_flat_bench_leg_pull_in", "fedb_seated_leg_tucks"] },
  { joints: ["lumbar", "hip", "shoulder", "cervical"], basis: "mechanics", ids: ["hf_108", "ntc_one_leg_dragon_flag", "ntc_tuck_dragon_flag", "wger_1954"] },
  {
    joints: ["shoulder", "elbow", "wrist", "hip", "lumbar"],
    basis: "mechanics",
    ids: [
      "hf_105", "hf_106", "hf_107", "ntc_high_v_sit", "wger_382", "wger_1853", "wger_1847", "wger_1704",
      "fedb_knee_hip_raise_on_parallel_bars",
    ],
  },
  {
    joints: ["shoulder", "elbow", "hip", "lumbar"],
    basis: "mechanics",
    ids: [
      "hf_110", "hf_111", "hanging_knee_raise", "fedb_hanging_pike", "wger_2756", "wger_1529",
      "fedb_wind_sprints", "fedb_gorilla_chin_crunch",
    ],
  },
  { joints: ["lumbar", "hip", "knee", "ankle", "shoulder"], basis: "mechanics", ids: ["wger_1099"] },
  { joints: ["shoulder", "elbow", "wrist", "lumbar", "hip", "knee"], basis: "mechanics", ids: ["hf_134"] },
  { joints: ["cervical", "lumbar", "hip", "knee"], basis: "mechanics", ids: ["hf_135"] },

  // Legs
  {
    joints: ["hip", "knee", "ankle"],
    basis: "measured",
    source: SINGLE_LEG_STUDY,
    ids: ["hf_71", "ntc_elevated_dragon_squat", "hf_72", "wger_1948"],
  },
  {
    joints: ["hip", "knee", "ankle"],
    basis: "mechanics",
    ids: [
      "hf_73", "hf_75", "hf_90", "hf_91", "hf_77", "hf_78", "hf_79", "hf_81", "hf_82", "fedb_sit_squats", "wger_977",
      "wger_1733", "wger_1208", "wger_1195", "wger_1963", "fedb_bodyweight_walking_lunge",
      "fedb_crossover_reverse_lunge", "fedb_split_squats", "fedb_suspended_split_squat", "wger_1324",
      "wger_986", "wger_2557", "wger_1907", "hf_150", "fedb_carioca_quick_step", "fedb_double_leg_butt_kick",
      "fedb_fast_skipping", "fedb_single_leg_butt_kick", "fedb_skating", "wger_1318", "wger_1584",
      "wger_1965", "wger_1962",
    ],
  },
  {
    joints: ["hip", "knee", "ankle", "lumbar"],
    basis: "mechanics",
    ids: ["wger_1706", "wger_206", "wger_1651", "wger_1734", "wger_722"],
  },
  {
    // The weight sits in the hands or on the arms, so the arms and back carry it too.
    joints: ["hip", "knee", "ankle", "lumbar", "shoulder", "elbow", "wrist"],
    basis: "mechanics",
    ids: [
      "fedb_front_squats_with_two_kettlebells", "fedb_goblet_squat", "fedb_one_arm_overhead_kettlebell_squats",
      "wger_1361", "wger_1640", "fedb_kettlebell_pistol_squat", "fedb_kettlebell_turkish_get_up_squat_style",
      "fedb_kettlebell_turkish_get_up_lunge_style", "hf_139", "hf_140", "hf_149",
    ],
  },
  { joints: ["knee", "hip"], basis: "mechanics", ids: ["wger_909"] },
  { joints: ["knee", "hip", "lumbar"], basis: "mechanics", ids: ["hf_84", "wger_1294"] },
  { joints: ["ankle"], basis: "mechanics", ids: ["hf_93", "wger_2661"] },
  {
    joints: ["hip", "lumbar"],
    basis: "mechanics",
    ids: [
      "hf_87", "fedb_single_leg_glute_bridge", "wger_1642", "wger_1234", "wger_1913",
      "fedb_hyperextensions_with_no_hyperextension_bench", "wger_1392", "wger_1809",
    ],
  },
  { joints: ["hip", "knee", "ankle", "lumbar"], basis: "mechanics", ids: ["hf_85", "wger_1736", "fedb_kettlebell_one_legged_deadlift"] },
  { joints: ["hip", "knee", "lumbar"], basis: "mechanics", ids: ["wger_1370", "wger_1003", "wger_1612"] },

  // Kettlebells and dumbbells
  {
    joints: ["hip", "knee", "lumbar", "shoulder"],
    basis: "mechanics",
    ids: ["wger_9", "wger_331", "fedb_one_arm_kettlebell_swings"],
  },
  {
    joints: ["hip", "knee", "lumbar", "shoulder", "elbow", "wrist"],
    basis: "mechanics",
    ids: [
      "fedb_kettlebell_dead_clean", "fedb_one_arm_kettlebell_clean", "fedb_kettlebell_sumo_high_pull",
      "fedb_alternating_hang_clean", "fedb_double_kettlebell_alternating_hang_clean", "fedb_kettlebell_hang_clean",
      "fedb_two_arm_kettlebell_clean", "wger_1360",
    ],
  },
  {
    joints: ["hip", "knee", "ankle", "lumbar", "shoulder", "elbow", "wrist"],
    basis: "mechanics",
    ids: [
      "fedb_double_kettlebell_jerk", "fedb_double_kettlebell_push_press", "fedb_double_kettlebell_snatch",
      "fedb_kettlebell_thruster", "fedb_one_arm_kettlebell_clean_and_jerk", "fedb_one_arm_kettlebell_jerk",
      "fedb_one_arm_kettlebell_push_press", "fedb_one_arm_kettlebell_snatch", "fedb_one_arm_kettlebell_split_jerk",
      "fedb_one_arm_kettlebell_split_snatch", "fedb_two_arm_kettlebell_jerk",
    ],
  },
  {
    joints: ["shoulder", "elbow", "wrist", "lumbar"],
    basis: "mechanics",
    ids: [
      "fedb_alternating_kettlebell_press", "fedb_kettlebell_arnold_press", "fedb_kettlebell_seated_press",
      "fedb_kettlebell_seesaw_press", "fedb_one_arm_kettlebell_military_press_to_the_side",
      "fedb_one_arm_kettlebell_para_press", "fedb_two_arm_kettlebell_military_press",
    ],
  },
  {
    joints: ["shoulder", "elbow", "wrist"],
    basis: "mechanics",
    ids: [
      "fedb_extended_range_one_arm_kettlebell_floor_press", "fedb_one_arm_kettlebell_floor_press",
      "fedb_kettlebell_overhead_triceps_extension",
    ],
  },
  {
    joints: ["shoulder", "elbow", "wrist", "hip", "lumbar"],
    basis: "mechanics",
    ids: ["fedb_advanced_kettlebell_windmill", "fedb_double_kettlebell_windmill", "fedb_kettlebell_windmill", "fedb_bent_press"],
  },
  { joints: ["shoulder", "elbow", "hip", "lumbar"], basis: "mechanics", ids: ["fedb_alternating_kettlebell_row", "fedb_one_arm_kettlebell_row", "fedb_two_arm_kettlebell_row"] },
  { joints: ["elbow", "wrist"], basis: "mechanics", ids: ["wger_974", "wger_975"] },
];

const JOINTS_BY_ID: ReadonlyMap<string, readonly LoadedJoint[]> = new Map(
  JOINT_LOAD_GROUPS.flatMap(({ ids, joints }) => ids.map((id) => [id, joints] as const)),
);

/** The entry's own joints plus the researched ones; own joints come first. */
export function loadedJointsFor(id: string, own: readonly string[]): string[] {
  return [...new Set([...own, ...(JOINTS_BY_ID.get(id) ?? [])])];
}
