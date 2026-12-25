# Work PB + session pulse reading Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show a quiet personal best under the work dose when one exists (#346), and show the zone-coloured BPM number in the session bar on work/rest when a strap is connected (#347).

**Architecture:** Reuse `personalBest` formatters for a work-only under-dose line fed by `loadMemories()`. Widen the session-bar pulse chip gate from warm-up-only to warm-up **or** connected, and strip the `Pulse ` prefix from live BPM chip text. No rest-rule or BLE changes.

**Tech Stack:** TypeScript, Vitest, happy-dom session UI tests, existing `session.css` / brass PB styling.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-12-03-work-pb-and-session-pulse-design.md`
- Issues: #346 (feature), #347 (bug); PRs target `dev`
- Implement in a git worktree from `origin/dev` (see `AGENTS.md`)
- PB: quiet only; hide when no `bestReps`; work screen only
- Pulse: digits-only when BPM set; work/rest chip only if `state.pulse.connected`; warm-up chip behaviour unchanged except digit copy
- Do not change rest extend / go-on zone logic

## File map

| File | Role |
|------|------|
| `src/library/personalBest.ts` | Add `personalBestWorkHtml` (`PB 12 reps` / `PB 40s`, empty → `""`) |
| `src/ui/sessionChalk.ts` | Insert work PB under dose; pulse show gate `isWarmupSurface \|\| connected` |
| `src/ui/sessionPulse.ts` | `pulseChipText`: BPM → String(bpm) only |
| `src/styles/session.css` | Quiet under-dose PB styles |
| `tests/library/personalBest.test.ts` | Helper coverage |
| `tests/ui/sessionWorkPb.test.ts` (new) | Work / rest / empty PB acceptance |
| `tests/ui/sessionRestFloor.test.ts` | Flip warm-up-only pulse expectations |
| `tests/ui/sessionPulse.test.ts`, `sessionScreen.test.ts`, `sessionStationSwipe.test.ts` | Expect digits-only chip text |

---

### Task 1: Work PB helper + under-dose line (#346)

**Files:**
- Modify: `src/library/personalBest.ts`
- Modify: `src/ui/sessionChalk.ts` (`workHtml` dose assembly ~595–630)
- Modify: `src/styles/session.css`
- Modify: `tests/library/personalBest.test.ts`
- Create: `tests/ui/sessionWorkPb.test.ts`

**Interfaces:**
- Consumes: `ExerciseMemory.bestReps`, `personalBestUnit`, `formatPersonalBestValue`, `loadMemories`, `EXERCISE_GRAPH` / `resolveExerciseTiming` (same as `workUnit`)
- Produces: `personalBestWorkHtml(bestReps: number | undefined, unit: PersonalBestUnit): string`

- [ ] **Step 1: Failing helper tests**

Add to `tests/library/personalBest.test.ts`:

```ts
it("renders a quiet work-screen PB only when a best exists", () => {
  expect(personalBestWorkHtml(undefined, "reps")).toBe("");
  expect(personalBestWorkHtml(12, "reps")).toBe(
    `<p class="session-pb" data-session-pb>PB 12 reps</p>`,
  );
  expect(personalBestWorkHtml(40, "s")).toBe(
    `<p class="session-pb" data-session-pb>PB 40s</p>`,
  );
});
```

- [ ] **Step 2: Run helper test — expect fail**

Run: `npx vitest run tests/library/personalBest.test.ts -v`  
Expected: FAIL — `personalBestWorkHtml` not exported / undefined

- [ ] **Step 3: Implement helper**

In `src/library/personalBest.ts`:

```ts
/** Quiet under-dose line on the work screen. Empty when no best. */
export function personalBestWorkHtml(
  bestReps: number | undefined,
  unit: PersonalBestUnit,
): string {
  if (bestReps === undefined) {
    return "";
  }
  const value = formatPersonalBestValue(bestReps);
  const suffix = unit === "s" ? "s" : " reps";
  return `<p class="session-pb" data-session-pb>PB ${escapeHtml(value)}${escapeHtml(suffix)}</p>`;
}
```

- [ ] **Step 4: Run helper test — expect pass**

Run: `npx vitest run tests/library/personalBest.test.ts -v`  
Expected: PASS

- [ ] **Step 5: Failing work-screen tests**

Create `tests/ui/sessionWorkPb.test.ts` (`@vitest-environment happy-dom`):

```ts
/** @vitest-environment happy-dom */
import { describe, expect, it } from "vitest";
import { DEFAULT_PLAN_QUEUE } from "../../src/data/seed";
import { EXERCISE_GRAPH } from "../../src/data/exerciseGraph";
import { emptyMemory, saveMemories } from "../../src/session/history";
import { resolveExerciseTiming } from "../../src/domain/timing";
import { shellHtml } from "../../src/ui/sessionChalk";
import { useMemoryStorage } from "../helpers/storage";
import { planLegs, workRest, workView } from "../helpers/restScreen";

useMemoryStorage(() => ({ "aurora.poc.planQueue.v1": JSON.stringify(DEFAULT_PLAN_QUEUE) }));

describe("work screen personal best", () => {
  it("shows quiet PB under the dose when memory has bestReps", () => {
    const planned = planLegs();
    const item = planned.work[0]!;
    saveMemories({
      [item.exerciseId]: { ...emptyMemory(item.exerciseId), bestReps: 12 },
    });
    const root = document.createElement("div");
    root.innerHTML = shellHtml(planned, workView(planned));
    const pb = root.querySelector("[data-session-pb]");
    expect(pb).not.toBeNull();
    const unit =
      resolveExerciseTiming(EXERCISE_GRAPH[item.exerciseId]!).effort === "hold"
        ? "s"
        : " reps";
    expect(pb!.textContent).toBe(`PB 12${unit === "s" ? "s" : " reps"}`);
    const dose = root.querySelector(".session-dose, .work-reps-row");
    expect(dose).not.toBeNull();
    expect(
      root.innerHTML.indexOf('data-session-pb'),
    ).toBeGreaterThan(root.innerHTML.indexOf("session-dose") >= 0
      ? root.innerHTML.indexOf("session-dose")
      : root.innerHTML.indexOf("work-reps-row"));
  });

  it("hides PB when there is no best", () => {
    const planned = planLegs();
    saveMemories({});
    const root = document.createElement("div");
    root.innerHTML = shellHtml(planned, workView(planned));
    expect(root.querySelector("[data-session-pb]")).toBeNull();
  });

  it("does not show work PB on rest", () => {
    const planned = planLegs();
    const item = planned.work[0]!;
    saveMemories({
      [item.exerciseId]: { ...emptyMemory(item.exerciseId), bestReps: 12 },
    });
    const root = document.createElement("div");
    root.innerHTML = shellHtml(planned, workRest(planned));
    expect(root.querySelector("[data-session-pb]")).toBeNull();
  });
});
```

Adjust the “under dose” index assertion if `work-reps-row` / hold markup differs — keep the intent: PB appears after the dose figure block inside the work hero.

- [ ] **Step 6: Run work PB tests — expect fail**

Run: `npx vitest run tests/ui/sessionWorkPb.test.ts -v`  
Expected: FAIL — no `[data-session-pb]` when memory has best

- [ ] **Step 7: Wire workHtml + CSS**

In `workHtml` (`sessionChalk.ts`), after `doseFigure`, before `doseNoteHtml`:

```ts
import { loadMemories } from "../session/history";
import { personalBestUnit, personalBestWorkHtml } from "../library/personalBest";
// ...
const graphExercise = EXERCISE_GRAPH[item.exerciseId];
const pbHtml = personalBestWorkHtml(
  loadMemories()[item.exerciseId]?.bestReps,
  personalBestUnit(graphExercise ?? {}),
);
const dose = `${doseFigure}
      ${pbHtml}
      ${doseNoteHtml(item, state.setIndex, reps)}
      ${weightControlsHtml(loadKg, state.addWeightKg)}`;
```

Add quiet styles in `session.css` (near `.session-dose`):

```css
.session .session-pb {
  margin: 0.15rem 0 0;
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--brass, #c9a227);
}
```

Use the project’s existing brass/token variable if one is already defined for PB; otherwise match Library brass.

- [ ] **Step 8: Run work PB + helper tests — expect pass**

Run: `npx vitest run tests/library/personalBest.test.ts tests/ui/sessionWorkPb.test.ts -v`  
Expected: PASS

- [ ] **Step 9: Commit**

```bash
git add src/library/personalBest.ts src/ui/sessionChalk.ts src/styles/session.css \
  tests/library/personalBest.test.ts tests/ui/sessionWorkPb.test.ts
git commit -m "$(cat <<'EOF'
feat: show quiet PB under work dose when best exists

Closes #346
EOF
)"
```

---

### Task 2: Session pulse on work/rest + digit-only chip (#347)

**Files:**
- Modify: `src/ui/sessionPulse.ts` (`pulseChipText`)
- Modify: `src/ui/sessionChalk.ts` (`shellHtml` pulse gate ~63)
- Modify: `tests/ui/sessionRestFloor.test.ts` (describe `pulse line only during the warm-up`)
- Modify: `tests/ui/sessionPulse.test.ts`, `tests/ui/sessionScreen.test.ts`, `tests/ui/sessionStationSwipe.test.ts` (any `Pulse ${n}` expectations for session chip)

**Interfaces:**
- Consumes: `isWarmupSurface`, `state.pulse.connected`, `state.bpm`
- Produces: chip visible on work/rest iff connected; chip text `${bpm}` when bpm set

- [ ] **Step 1: Failing / updated pulse visibility tests**

Replace the rest-floor pulse describe in `tests/ui/sessionRestFloor.test.ts` with:

```ts
describe("pulse chip on warm-up and when connected", () => {
  it("shows the pulse chip on warm-up stations and gaps", () => {
    const planned = planLegs();
    const station = baseState(planned);
    station.phase = "warmup";
    station.warmupIndex = 0;
    expect(mount(planned, station).querySelector(".pulse-chip")).not.toBeNull();
    expect(mount(planned, warmupGap(planned)).querySelector(".pulse-chip")).not.toBeNull();
  });

  it("hides the chip on work and rest when not connected, keeping Strap", () => {
    const planned = planLegs();
    for (const state of [workView(planned), workRest(planned)]) {
      state.pulse = { ...state.pulse, connected: false };
      const root = mount(planned, state);
      expect(root.querySelector(".pulse-chip"), state.phase).toBeNull();
      expect(root.querySelector("footer.session-bar .strap"), state.phase).not.toBeNull();
    }
  });

  it("shows the chip on work and rest when connected", () => {
    const planned = planLegs();
    for (const state of [workView(planned), workRest(planned)]) {
      state.pulse = { connected: true, lastValidAtMs: Date.now(), lastShoutAtMs: null };
      state.bpm = 142;
      const root = mount(planned, state);
      const chip = root.querySelector(".pulse-chip");
      expect(chip, state.phase).not.toBeNull();
      expect(chip!.textContent).toBe("142");
      expect(root.querySelector("footer.session-bar .strap"), state.phase).not.toBeNull();
    }
  });
});
```

Update session chip string assertions from `Pulse 150` / `Pulse 72` / `Pulse 62` to `150` / `72` / `62` in:
- `tests/ui/sessionPulse.test.ts`
- `tests/ui/sessionScreen.test.ts`
- `tests/ui/sessionStationSwipe.test.ts` (session bar only; leave Today `Pulse:` idle copy alone)

- [ ] **Step 2: Run pulse-related tests — expect fail**

Run: `npx vitest run tests/ui/sessionRestFloor.test.ts tests/ui/sessionPulse.test.ts tests/ui/sessionScreen.test.ts tests/ui/sessionStationSwipe.test.ts -v`  
Expected: FAIL on work/rest chip missing and/or still prefixed with `Pulse `

- [ ] **Step 3: Implement gate + digit text**

In `sessionChalk.ts` `shellHtml`:

```ts
${pulseBarHtml(
  state,
  surface.barActions,
  isWarmupSurface(planned, state) || state.pulse.connected,
)}
```

In `sessionPulse.ts`:

```ts
export function pulseChipText(state: ViewState): string {
  return state.bpm === null ? IDLE_CHIP : String(state.bpm);
}
```

- [ ] **Step 4: Run pulse-related tests — expect pass**

Run: `npx vitest run tests/ui/sessionRestFloor.test.ts tests/ui/sessionPulse.test.ts tests/ui/sessionScreen.test.ts tests/ui/sessionStationSwipe.test.ts -v`  
Expected: PASS

- [ ] **Step 5: Regression — work PB + pulse together**

Run: `npx vitest run tests/library/personalBest.test.ts tests/ui/sessionWorkPb.test.ts tests/ui/sessionRestFloor.test.ts tests/ui/sessionPulse.test.ts tests/ui/sessionScreen.test.ts -v`  
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/ui/sessionPulse.ts src/ui/sessionChalk.ts \
  tests/ui/sessionRestFloor.test.ts tests/ui/sessionPulse.test.ts \
  tests/ui/sessionScreen.test.ts tests/ui/sessionStationSwipe.test.ts
git commit -m "$(cat <<'EOF'
fix: show BPM on work/rest when strap connected

Closes #347
EOF
)"
```

---

## Spec coverage check

| Spec requirement | Task |
|------------------|------|
| Quiet PB under dose when best exists | Task 1 |
| Hide PB when no best | Task 1 |
| No PB on rest | Task 1 |
| No mid-set chase / new-PB toast | N/A (out of scope — not built) |
| Chip on work+rest when connected | Task 2 |
| No chip when not connected on work/rest | Task 2 |
| Digits-only BPM text | Task 2 |
| Warm-up chip still shown | Task 2 |
| Zone colours / lost strap unchanged | Task 2 (no logic change beyond text/gate) |
