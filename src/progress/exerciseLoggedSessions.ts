import type { HistoryEntry } from "../domain/program";
import type { Exercise } from "../domain/types";
import {
  buildHistorySessionBlocks,
  type HistorySessionBlock,
} from "./historySessionBlocks";

/** How many recent sessions Library detail shows under Logged sets (#381). */
export const EXERCISE_LOGGED_SESSIONS_LIMIT = 5;

export interface ExerciseLoggedSession {
  sessionId: string;
  when: string;
  /** Completed reps per set, oldest set first (History card order). */
  completedRepsBySet: number[];
  averageBpm?: number;
  legacy: boolean;
  /** Legacy sessions only — total sets that day when per-set reps were not stored. */
  sessionSetCount?: number;
}

export interface ExerciseLoggedSessionsModel {
  sessions: ExerciseLoggedSession[];
  hasLegacy: boolean;
}

/**
 * Recent sessions that include `exerciseId`, newest first, capped for Library
 * detail. Same rollups as History (`8 / 8 / 7`), not one row per set (#381).
 */
export function buildExerciseLoggedSessions(input: {
  history: readonly HistoryEntry[];
  graph: Record<string, Exercise>;
  exerciseId: string;
  limit?: number;
}): ExerciseLoggedSessionsModel {
  const limit = input.limit ?? EXERCISE_LOGGED_SESSIONS_LIMIT;
  assertPositiveLimit(limit);
  const sessions = sessionsForExercise(input).slice(0, limit);
  return {
    sessions,
    hasLegacy: sessions.some((session) => session.legacy),
  };
}

function sessionsForExercise(input: {
  history: readonly HistoryEntry[];
  graph: Record<string, Exercise>;
  exerciseId: string;
}): ExerciseLoggedSession[] {
  const { blocks } = buildHistorySessionBlocks({
    history: input.history,
    graph: input.graph,
    filter: { kind: "exercise", exerciseId: input.exerciseId },
  });
  return blocks.flatMap((block) => {
    const session = sessionFromBlock(block, input.exerciseId);
    return session ? [session] : [];
  });
}

function sessionFromBlock(
  block: HistorySessionBlock,
  exerciseId: string,
): ExerciseLoggedSession | null {
  if (block.legacy) {
    return legacySessionFromBlock(block, exerciseId);
  }
  return modernSessionFromBlock(block, exerciseId);
}

function legacySessionFromBlock(
  block: HistorySessionBlock,
  exerciseId: string,
): ExerciseLoggedSession | null {
  const legacy = block.legacyRows.find((row) => row.exerciseId === exerciseId);
  if (!legacy) {
    return null;
  }
  return {
    sessionId: block.sessionId,
    when: block.completedAt,
    completedRepsBySet: [],
    legacy: true,
    sessionSetCount: legacy.sessionSetCount,
  };
}

function modernSessionFromBlock(
  block: HistorySessionBlock,
  exerciseId: string,
): ExerciseLoggedSession | null {
  const rollup = block.exercises.find((row) => row.exerciseId === exerciseId);
  if (!rollup) {
    return null;
  }
  return {
    sessionId: block.sessionId,
    when: block.completedAt,
    completedRepsBySet: [...rollup.completedRepsBySet],
    legacy: false,
    ...(rollup.averageBpm !== undefined ? { averageBpm: rollup.averageBpm } : {}),
  };
}

function assertPositiveLimit(limit: number): void {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new Error(`Logged-sessions limit must be a positive integer; got ${limit}`);
  }
}
