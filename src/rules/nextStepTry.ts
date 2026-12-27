import { EXERCISE_GRAPH } from "../data/exerciseGraph";
import { standardsFor } from "../domain/skillTier";
import type { Dose, ExerciseMemory, Readiness } from "../domain/types";
import { resolveExerciseTiming } from "../domain/timing";
import { suitsSoreJoints } from "../safety/soreJoints";
import { mayTryNext } from "./rungProgress";

/** Starts the line about trying the next step, so a lighter day can drop it. */
const TRY_PREFIX = "First, ";
/** [C] A few short tries, far fewer than the 8 sets GMB gives; they replace one main set. */
const TRIES = 2;

export interface NextStepTry {
  dose: Dose;
  note: string;
}

interface TryInput {
  exerciseId: string;
  nextId: string | undefined;
  dose: Dose;
  memory: ExerciseMemory | undefined;
  nextMemory: ExerciseMemory | undefined;
  readiness: Readiness;
}

/**
 * Before the six weeks are up, a step that is already good enough opens with
 * short tries of the next one, then goes back to its own sets (GMB, #451).
 * The length is the next step's lowest Library standard. Tries are not logged
 * and never count for or against.
 */
export function nextStepTry({ exerciseId, nextId, dose, memory, nextMemory, readiness }: TryInput): NextStepTry | undefined {
  const next = nextId ? EXERCISE_GRAPH[nextId] : undefined;
  const standards = next && standardsFor(next);
  if (!next || !standards || dose.sets < 2 || !mayTryNext(exerciseId, memory, nextMemory) || !suitsSoreJoints(next, readiness.painJoints)) {
    return undefined;
  }
  const unit = unitOf(resolveExerciseTiming(next).effort === "hold", standards.novice);
  return {
    dose: { ...dose, sets: dose.sets - 1 },
    note: `${TRY_PREFIX}${TRIES} short tries of ${next.name}, up to ${standards.novice} ${unit} each. Stop before your form breaks. No need to log them.`,
  };
}

function unitOf(isHold: boolean, count: number): string {
  if (isHold) {
    return "s";
  }
  return count === 1 ? "rep" : "reps";
}

/** A day made lighter keeps its moves but has no tries of a harder one. Older saved sessions may lack the list. */
export function withoutTry(cautions: readonly string[] = []): string[] {
  return cautions.filter((text) => !text.startsWith(TRY_PREFIX));
}
