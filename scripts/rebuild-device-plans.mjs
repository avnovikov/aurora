/**
 * Produce a local storage patch from a phone snapshot without touching the
 * phone. Queue IDs/order, schedule overrides and workout history stay intact.
 * Usage: npx tsx scripts/rebuild-device-plans.mjs path/to/snapshot.json [--reset-legacy-slots]
 */
import { readFileSync } from "node:fs";
import { Window } from "happy-dom";

const PLAN_DAYS = "aurora.poc.planDays.v1";
const PLAN_QUEUE = "aurora.poc.planQueue.v1";
const MEMORY = "aurora.poc.memory.v2";

const path = process.argv[2];
if (!path) {
  throw new Error("Pass an explicit snapshot path (see scripts/pull-secure-snapshot.mjs).");
}
const flag = process.argv[3];
if ((flag && flag !== "--reset-legacy-slots") || process.argv.length > 4) {
  throw new Error("The only supported option is --reset-legacy-slots.");
}
const { secureStorage } = JSON.parse(readFileSync(path, "utf8"));
if (!Array.isArray(secureStorage?.[PLAN_QUEUE]?.items)) {
  throw new Error("Snapshot is missing a valid saved plan queue.");
}
if (secureStorage["aurora.poc.session.v1"]) {
  throw new Error("Finish the active session before rebuilding its queued template.");
}

const window = new Window({ url: "https://localhost/" });
Object.defineProperty(globalThis, "localStorage", { value: window.localStorage });
for (const [key, value] of Object.entries(secureStorage)) {
  localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
}

const { resolveTemplate } = await import("../src/plan/templates.ts");
const { savePlanDays } = await import("../src/plan/planDays.ts");
const { loadAthleteState } = await import("../src/ui/athleteState.ts");
const { rebuildQueuedBlockDays } = await import("../src/plan/rebuildQueuedBlockDays.ts");
const { declareLevelForDays } = await import("../src/plan/levelDeclare.ts");

const athlete = loadAthleteState();
const originals = secureStorage[PLAN_QUEUE].items.map(resolveTemplate);
const rebuilt = rebuildQueuedBlockDays(originals, athlete, flag ? "reset" : "preserve")
  .filter((day, index) => day !== originals[index]);
for (const day of originals.filter((day) => day.block)) {
  const ambiguous = day.slots.filter((slot) => !slot.pinned && slot.generatedExerciseId === undefined);
  if (ambiguous.length) {
    console.error(`${day.name}: ${flag ? "explicitly resetting" : "keeping"} legacy slots: ${ambiguous.map((slot) => slot.label).join(", ")}`);
  }
}
savePlanDays(rebuilt);

const patch = { [PLAN_DAYS]: JSON.parse(localStorage.getItem(PLAN_DAYS) ?? "{}") };
if (athlete.level && rebuilt.length) {
  patch[MEMORY] = declareLevelForDays(athlete.memories, rebuilt, athlete.level);
}
console.error(`Rebuilt ${rebuilt.length} queued days in place. No changes made to the phone.`);
console.log(JSON.stringify(patch, null, 2));
