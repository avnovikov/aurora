import type { ExerciseType, MuscleEntry, Pattern } from "../../domain/types";
import type { LoadRegion, SeedExercise } from "../seed";

/** Attribution of every in-house move: only the move list was referenced; names are generic and cues are ours. */
export const NTC_ATTRIBUTION = "NTC-style bodyweight move (cues written in-house)";

export interface NtcMove {
  id: string;
  name: string;
  pattern: Pattern;
  type: ExerciseType;
  muscles: MuscleEntry[];
  joints: string[];
  regions: LoadRegion[];
  cues: string[];
  role?: SeedExercise["role"];
  /** Timed interval (seconds) instead of counted reps. */
  timed?: boolean;
  effort?: SeedExercise["effort"];
  standards?: SeedExercise["standards"];
  standardsSource?: SeedExercise["standardsSource"];
  easierId?: string;
  harderId?: string;
  description?: string;
  steps?: string[];
  mistakes?: string[];
  sources?: string[];
  difficulty?: SeedExercise["difficulty"];
}

export const p = (group: MuscleEntry["group"]): MuscleEntry => ({ group, role: "primary" });
export const s = (group: MuscleEntry["group"]): MuscleEntry => ({ group, role: "secondary" });
export const st = (group: MuscleEntry["group"]): MuscleEntry => ({ group, role: "stabilizer" });

export function ntc(move: NtcMove): SeedExercise {
  const { timed, role, description, effort, standards, standardsSource, ...rest } = move;
  return {
    ...rest,
    role: role ?? "work",
    ...(timed || effort ? { effort: effort ?? ("hold" as const) } : {}),
    ...(standards ? { standards } : {}),
    ...(standardsSource ? { standardsSource } : {}),
    description: description ?? move.cues.join(". ") + ".",
    attribution: NTC_ATTRIBUTION,
    sources: move.sources ?? [NTC_ATTRIBUTION],
  };
}
