#!/usr/bin/env node
/**
 * Pull AuroraSecure keys from the phone via adb + CDP (debuggable build).
 * Usage: node scripts/pull-secure-snapshot.mjs [basename]
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const PKG = "com.aurora.alvorada";
const PORT = 9333;
const KEYS = [
  "aurora.poc.deload.v1",
  "aurora.poc.excludedExercises.v1",
  "aurora.poc.history.v1",
  "aurora.poc.levelsToConfirm.v1",
  "aurora.poc.lightenLearning.v1",
  "aurora.poc.memory.v1",
  "aurora.poc.memory.v2",
  "aurora.poc.planDays.v1",
  "aurora.poc.planLevel.v1",
  "aurora.poc.planLevelRaiseNotice.v1",
  "aurora.poc.planQueue.v1",
  "aurora.poc.profile.v1",
  "aurora.poc.scheduleOverride.v1",
  "aurora.poc.session.v1",
  "aurora.poc.templateOverrides.v1",
  "aurora.poc.warmupHr.v1",
];

const adb = (...args) => execFileSync("adb", args, { encoding: "utf8" }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

const expression = `(() => {
  const keys = ${JSON.stringify(KEYS)};
  if (!window.AuroraSecure) return JSON.stringify({ error: "no AuroraSecure" });
  const data = {};
  for (const k of keys) {
    const v = window.AuroraSecure.getItem(k);
    if (v == null || v === "") continue;
    try { data[k] = JSON.parse(v); } catch { data[k] = v; }
  }
  return JSON.stringify({ ok: true, keys: Object.keys(data), data });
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
  ws.send(
    JSON.stringify({
      id: 1,
      method: "Runtime.evaluate",
      params: { expression, returnByValue: true },
    }),
  );
});
ws.close();
if (reply.error || reply.result?.exceptionDetails) {
  throw new Error(JSON.stringify(reply.error ?? reply.result.exceptionDetails));
}

const parsed = JSON.parse(reply.result.result.value);
if (parsed.error) throw new Error(parsed.error);

const capturedAt = new Date().toISOString();
const device = adb("shell", "getprop", "ro.product.model");
const versionName = adb("shell", "dumpsys", "package", PKG).match(/versionName=(\S+)/)?.[1];
const out = {
  capturedAt,
  device,
  app: { package: PKG, versionName },
  secureStorage: parsed.data,
};

const stamp = capturedAt.replace(/[:.]/g, "-");
const base = process.argv[2]?.replace(/[^a-zA-Z0-9._-]/g, "") || `secure-${stamp}.json`;
const name = base.endsWith(".json") ? base : `${base}.json`;
const dir = resolve(".device-snapshots");
mkdirSync(dir, { recursive: true });
const file = resolve(dir, name);
// Intentional local USB capture of the user's own device into gitignored .device-snapshots/.
// codeql[js/http-to-file-access] Dev-only adb/CDP dump; never shipped or committed (#315).
writeFileSync(file, `${JSON.stringify(out, null, 2)}\n`);
console.log(`wrote ${file}`);

for (const [k, v] of Object.entries(out.secureStorage)) {
  const n = Array.isArray(v)
    ? `${v.length} items`
    : v && typeof v === "object"
      ? `${Object.keys(v).length} keys`
      : JSON.stringify(v);
  console.log(`  ${k}: ${n}`);
}
