/** Which moves suit a joint marked sore at check-in (#446). */

interface WithJoints {
  joints: readonly string[];
}

/** True when the move is known to load a sore joint. */
export function loadsSoreJoint(exercise: WithJoints, painJoints: readonly string[]): boolean {
  return exercise.joints.some((joint) => painJoints.includes(joint));
}

/** A move with no joint data is unknown, never safe, while something is sore. */
export function hasUnknownLoad(exercise: WithJoints, painJoints: readonly string[]): boolean {
  return painJoints.length > 0 && exercise.joints.length === 0;
}

/** Whether Aurora may choose this move with these joints sore. */
export function suitsSoreJoints(exercise: WithJoints, painJoints: readonly string[]): boolean {
  return !loadsSoreJoint(exercise, painJoints) && !hasUnknownLoad(exercise, painJoints);
}
