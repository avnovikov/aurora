# Cool-down lead-in countdown Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On cool-down Start, run a 10s Get ready rest (voice: Get ready… then 5–1–Go) before the first stretch.

**Architecture:** Mirror `enterWorkAfterWarmup`: `enterCooldownLeadIn` sets `phase: "rest"`, `restLeft: 10`, and an in-memory `cooldownLeadIn` flag so chalk uses the Get ready rest hero (first stretch as next) instead of a station gap. On rest complete, `startCooldown` + first hold as today. Reuse `cueSchedule` / `startRest` with voice on.

**Tech Stack:** TypeScript, Vitest, existing session UI/voice.

## Global Constraints

- `COOLDOWN_LEAD_IN_SECONDS = 10`
- Reuse rest voice schedule; no new WAVs
- Lead-in only from done → Start; no replay on mid–cool-down resume
- Spec: `docs/superpowers/specs/2026-12-13-cooldown-lead-in-countdown-design.md`

---

### Task 1: State helper + Get ready detection

**Files:**
- Modify: `src/ui/sessionTypes.ts` — add `cooldownLeadIn: boolean`
- Modify: `src/ui/sessionState.ts` — constant, `enterCooldownLeadIn`, widen `startCooldown`, extend `isGetReadyRest`
- Test: `tests/ui/sessionCooldown.test.ts`

**Interfaces:**
- Produces: `COOLDOWN_LEAD_IN_SECONDS`, `enterCooldownLeadIn(planned, state): number`, `startCooldown` accepts done or lead-in rest, `isGetReadyRest` true when `cooldownLeadIn`

- [ ] **Step 1: Failing tests** for lead-in sets rest/10/`isGetReadyRest`, then `startCooldown` → cooldown index 0; mid-cooldown advance has no lead-in flag

- [ ] **Step 2: Implement** minimal state changes; init/resume set `cooldownLeadIn: false`

- [ ] **Step 3: Tests pass** — `npx vitest run tests/ui/sessionCooldown.test.ts`

- [ ] **Step 4: Commit** `feat(session): cool-down lead-in state helper`

### Task 2: Chalk + wire Start

**Files:**
- Modify: `src/ui/sessionChalk.ts` — lead-in uses Get ready rest hero with first cool-down move (not gap at index+1); skip ramp tagline for cool-down lead-in
- Modify: `src/ui/sessionView.ts` — `onStartCooldown` → lead-in + `startRest` → `startCooldown` + hold
- Test: `tests/ui/sessionCooldown.test.ts` (shellHtml Get ready)

- [ ] **Step 1: Failing chalk/HTML assertion**

- [ ] **Step 2: Implement chalk + view wiring**

- [ ] **Step 3: Run** `npx vitest run tests/ui/sessionCooldown.test.ts tests/ui/sessionTransition.test.ts` + `npx tsc --noEmit`

- [ ] **Step 4: Commit** `feat(session): 10s Get ready before cool-down`
