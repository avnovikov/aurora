import { GOAL_PATHS, type GoalPath } from "../goalPaths";

export interface StepLinks {
  easierId?: string;
  harderId?: string;
}

/**
 * Easier and harder links from the goal paths (#443), so an ordinary day
 * cannot skip a step either. An ordinary first step stays unlinked: it leads
 * several ways (Crow Pose to the handstand, Ring Support Hold to dips), and
 * the path itself knows it comes first. An earlier path wins.
 */
export function linksFromPaths(paths: readonly GoalPath[] = GOAL_PATHS): Map<string, StepLinks> {
  const links = new Map<string, StepLinks>();
  const link = (easierId: string, harderId: string): void => {
    links.set(easierId, { harderId, ...links.get(easierId) });
    links.set(harderId, { easierId, ...links.get(harderId) });
  };
  for (const path of paths) {
    path.rungs.slice(1).forEach((id, index) => {
      const below = path.rungs[index]!;
      if (index > 0 || isNewStep(below)) {
        link(below, id);
      }
    });
    const last = path.rungs.at(-1);
    for (const goal of path.goalIds.filter((id) => !path.rungs.includes(id))) {
      if (last) {
        link(last, goal);
      }
    }
  }
  return links;
}

/** Steps added for the paths have no other link to keep. */
function isNewStep(id: string): boolean {
  return id.startsWith("ntc_");
}
