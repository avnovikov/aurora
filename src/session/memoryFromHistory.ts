import type { HistoryEntry, HistorySetRecord } from "../domain/program";
import type { ExerciseMemory, LastSession } from "../domain/types";
import { sessionAfter } from "../rules/lastSessionDose";
import { createKeyValueStore, readJson } from "../storage/keyValueStore";
import { HISTORY_KEY, MEMORY_FROM_HISTORY_KEY, MEMORY_V2_KEY } from "../storage/storageKeys";

type Memories = Record<string, ExerciseMemory>;

const historyStore = createKeyValueStore(HISTORY_KEY);
const memoryStore = createKeyValueStore(MEMORY_V2_KEY);
const doneStore = createKeyValueStore(MEMORY_FROM_HISTORY_KEY);

function workedSets(entry: HistoryEntry): HistorySetRecord[] {
  return (entry.sets ?? []).filter((set) => set.stopReason !== "skipped" && set.completedReps > 0);
}

function sessionOf(sets: readonly HistorySetRecord[], at: string): Omit<LastSession, "before"> {
  return {
    reps: sets.map(({ completedReps }) => completedReps),
    metPlan: sets.every(({ completedReps, prescribedReps }) => completedReps >= prescribedReps),
    at,
  };
}

/**
 * Note each move's last session (#459). Moves without a record stay out. Bests stay
 * as stored: those of imported workouts were lowered for their age on purpose.
 */
export function withLastSessions(memories: Readonly<Memories>, history: readonly HistoryEntry[]): Memories {
  const sessions = new Map<string, LastSession>();
  const oldestFirst = [...history].sort((a, b) => a.completedAt.localeCompare(b.completedAt));
  for (const entry of oldestFirst) {
    const sets = workedSets(entry);
    for (const id of new Set(sets.map(({ exerciseId }) => exerciseId))) {
      const session = sessionOf(sets.filter(({ exerciseId }) => exerciseId === id), entry.completedAt);
      sessions.set(id, sessionAfter(sessions.get(id), session));
    }
  }
  const withLast = Object.entries(memories).map(([id, memory]) => {
    const last = sessions.get(id);
    return [id, last ? { ...memory, last } : memory] as const;
  });
  return Object.fromEntries(withLast);
}

/** Runs once at boot, after the memory migration. A failure changes nothing and is tried again next time. */
export function ensureMemoryFromHistory(now: Date = new Date()): void {
  if (doneStore.read()) {
    return;
  }
  try {
    const memories = readJson<Memories>(memoryStore, {});
    const history = readJson<HistoryEntry[]>(historyStore, []);
    if (history.length > 0 && Object.keys(memories).length > 0) {
      memoryStore.write(JSON.stringify(withLastSessions(memories, history)));
    }
    doneStore.write(JSON.stringify(now.toISOString()));
  } catch (error) {
    console.warn("Aurora: reading last sessions from History failed; memory left as it was", error);
  }
}
