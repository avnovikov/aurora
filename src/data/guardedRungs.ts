/**
 * Skills whose steps are kept long enough before the next one (#447), easiest
 * first. Planche and dragon flag to begin with; add a ladder to guard it.
 * Ordinary moves on the same paths (hollow hold) keep the usual rules.
 */
export const GUARDED_LADDERS: readonly (readonly string[])[] = [
  [
    "hf_129", // Crow Pose
    "ntc_straight_arm_frog_stand",
    "hf_32", // Tuck Planche
    "ntc_advanced_tuck_planche",
    "hf_33", // Straddle Planche
    "ntc_half_lay_planche",
    "hf_34", // Full Planche
  ],
  ["hf_31"], // Planche Lean: its Library link leads to Tuck Planche
  [
    "hf_122", // Lying Leg Raise
    "ntc_tuck_dragon_flag",
    "ntc_one_leg_dragon_flag",
    "hf_108", // Dragon Flag
  ],
];

interface Neighbours {
  previousId?: string;
  nextId?: string;
}

const NEIGHBOURS: ReadonlyMap<string, Neighbours> = new Map(
  GUARDED_LADDERS.flatMap((ladder) =>
    ladder.map((id, index): [string, Neighbours] => [id, { previousId: ladder[index - 1], nextId: ladder[index + 1] }]),
  ),
);

export function isGuarded(exerciseId: string): boolean {
  return NEIGHBOURS.has(exerciseId);
}

export function guardedNeighbours(exerciseId: string): Neighbours {
  return NEIGHBOURS.get(exerciseId) ?? {};
}
