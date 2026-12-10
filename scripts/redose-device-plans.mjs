/**
 * Raise-only re-dose generated plan days from current memories (#367) and
 * push planDays (+ memory.v2 after load sync) to the phone via adb + CDP.
 *
 * Usage: npx tsx scripts/redose-device-plans.mjs [.device-snapshots/foo.json]
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { resolve, basename } from "node:path";

const PKG = "com.aurora.alvorada";
const PORT = 9333;
const MEMORY_V2 = "aurora.poc.memory.v2";
const PLAN_DAYS = "aurora.poc.planDays.v1";
const PLAN_QUEUE = "aurora.poc.planQueue.v1";

const adb = (...args) => execFileSync("adb", args, { encoding: "utf8" }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const latestSnapshot = () => {
  const files = readdirSync(".device-snapshots")
    .filter((f) => f.endsWith(".json") && !f.startsWith("redosed-") && !f.startsWith("rebuilt-"))
    .sort();
  return files.length ? resolve(".device-snapshots", files.at(-1)) : "";
};

const snapshotPath = resolve(process.argv[2] ?? latestSnapshot());
if (!snapshotPath || snapshotPath.endsWith("/")) {
  throw new Error("Pass a snapshot path or leave one under .device-snapshots/");
}

const snapshot = JSON.parse(readFileSync(snapshotPath, "utf8"));
const secure = snapshot.secureStorage;
if (!secure?.[PLAN_DAYS] || !secure?.[MEMORY_V2] || !secure?.[PLAN_QUEUE]) {
  throw new Error(`Snapshot missing ${PLAN_DAYS}, ${PLAN_QUEUE}, or ${MEMORY_V2}`);
}

const { Window } = await import("happy-dom");
const win = new Window({ url: "https://localhost/" });
globalThis.window = win;
globalThis.document = win.document;
globalThis.localStorage = win.localStorage;
if (!globalThis.crypto?.randomUUID) {
  Object.defineProperty(globalThis, "crypto", { value: win.crypto, configurable: true });
}

for (const [key, value] of Object.entries(secure)) {
  localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
}

const { loadMemories, saveMemories } = await import("../src/session/history.ts");
const { loadPlanLevel, planLevelTier } = await import("../src/plan/planLevel.ts");
const { redoseQueuedDays } = await import("../src/plan/redoseQueuedDays.ts");

const memories = loadMemories(new Date());
saveMemories(memories);

const queue = JSON.parse(localStorage.getItem(PLAN_QUEUE));
const daysById = JSON.parse(localStorage.getItem(PLAN_DAYS));
const result = redoseQueuedDays({
  queueItems: queue.items,
  daysById,
  memories,
  planLevel: planLevelTier(loadPlanLevel()),
});

for (const day of result.days) {
  daysById[day.id] = day;
}
localStorage.setItem(PLAN_DAYS, JSON.stringify(daysById));
localStorage.setItem(MEMORY_V2, JSON.stringify(memories));

const outDir = resolve(".device-snapshots");
mkdirSync(outDir, { recursive: true });
const outFile = resolve(outDir, `redosed-${basename(snapshotPath)}`);
writeFileSync(
  outFile,
  JSON.stringify(
    {
      from: snapshotPath,
      changes: result.changes,
      planDays: daysById,
      memoryV2Keys: Object.keys(memories).length,
    },
    null,
    2,
  ),
);

console.log(`re-dosed ${result.changes.length} slots; wrote ${outFile}`);
for (const c of result.changes) {
  console.log(`  ${c.dayName}: ${c.exerciseId} ${c.beforeReps} → ${c.afterReps}`);
}

let pid = "";
try {
  pid = adb("shell", "pidof", PKG).split(/\s+/)[0] ?? "";
} catch {
  pid = "";
}
if (!pid) {
  adb("shell", "monkey", "-p", PKG, "-c", "android.intent.category.LAUNCHER", "1");
  for (let i = 0; i < 20 && !pid; i++) {
    await sleep(500);
    try {
      pid = adb("shell", "pidof", PKG).split(/\s+/)[0] ?? "";
    } catch {
      pid = "";
    }
  }
  await sleep(2000);
}
if (!pid) throw new Error(`${PKG} is not running`);

adb("forward", `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`);
const pages = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const page = pages.find((p) => p.type === "page" && String(p.url).startsWith("https://localhost"));
if (!page) throw new Error("Aurora WebView page not found");

const payload = {
  [PLAN_DAYS]: daysById,
  [MEMORY_V2]: memories,
};
const expression = `(() => {
  const data = ${JSON.stringify(payload)};
  if (!window.AuroraSecure) return JSON.stringify({ error: "no AuroraSecure" });
  for (const [k, v] of Object.entries(data)) {
    window.AuroraSecure.setItem(k, JSON.stringify(v));
  }
  return JSON.stringify({ ok: true, keys: Object.keys(data) });
})()`;

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => {
  ws.onopen = res;
  ws.onerror = rej;
});
const reply = await new Promise((res) => {
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id === 1) res(d);
  };
  ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression, returnByValue: true } }));
});
ws.close();
const value = reply?.result?.result?.value;
console.log("device write:", value);
adb("shell", "am", "force-stop", PKG);
adb("shell", "monkey", "-p", PKG, "-c", "android.intent.category.LAUNCHER", "1");
console.log("pushed memory + planDays and relaunched the app");
