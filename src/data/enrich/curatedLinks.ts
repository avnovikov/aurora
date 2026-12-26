/**
 * Skill steps in order, easiest first (#443). Source links skipped or
 * misplaced some of these, so a session could advance Tuck Planche straight
 * to Full Planche. Order: Overcoming Gravity 2 charts (Low), see
 * docs/superpowers/specs/2026-12-26-elite-goal-paths-design.md.
 */
export const SKILL_CHAINS: readonly (readonly string[])[] = [
  ["hf_31", "hf_32", "hf_33", "hf_34"], // Planche Lean, Tuck, Straddle, Full
  ["hf_57", "hf_58", "hf_59"], // Tuck Front Lever, Full, Front Lever Row
  ["hf_50", "hf_52"], // Archer Pull-Up, One-Arm Pull-Up
  ["hf_6", "hf_8"], // Archer Push-Up, One-Arm Push-Up
];

export interface StepLinks {
  easierId?: string;
  harderId?: string;
}

/** Neighbours on each chain; the ends keep whatever link they already have. */
export function linksFromChains(chains: readonly (readonly string[])[]): Map<string, StepLinks> {
  const links = new Map<string, StepLinks>();
  for (const chain of chains) {
    chain.forEach((id, index) => {
      const known = links.get(id);
      links.set(id, {
        easierId: known?.easierId ?? chain[index - 1],
        harderId: known?.harderId ?? chain[index + 1],
      });
    });
  }
  return links;
}
