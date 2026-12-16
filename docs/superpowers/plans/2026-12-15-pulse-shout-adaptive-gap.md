# Pulse shout adaptive gap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** At most one pulse-lost shout per work set; threshold = max(15s, mean+1σ) of recovered gaps, persisted on device.

**Architecture:** Welford stats in `pulseGapStats`; shout gate in `pulseAlert` with `shoutedThisSet`; record gaps on BPM in session; coral unchanged.

**Tech Stack:** TypeScript, Vitest, keyValueStore / AuroraSecure.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-12-15-pulse-shout-adaptive-gap-design.md`
- Floor 15s; coral 5s; MIN_GAPS=5; noise floor 500ms; key `aurora.poc.pulseGap.v1`

---

### Task 1: pulseGapStats + storage key

**Files:** Create `src/pulse/pulseGapStats.ts`, `tests/pulse/pulseGapStats.test.ts`; modify `src/storage/storageKeys.ts`

- [ ] Welford update, sample σ, threshold, load/save
- [ ] Tests for floor / mean+σ / tiny gaps
- [ ] Commit

### Task 2: pulseAlert once-per-set + threshold

**Files:** `src/voice/pulseAlert.ts`, `src/ui/pulseState.ts`, tests

- [ ] Add `shoutedThisSet`; shout uses threshold + !shoutedThisSet; drop 15s repeat
- [ ] Update pulseAlert tests
- [ ] Commit

### Task 3: Wire sessionView

**Files:** `src/ui/sessionView.ts` (+ any completeSet / set advance hooks)

- [ ] Load stats; on BPM record gap + clear non-work latch; on new set clear latch; tick uses threshold
- [ ] Tests if needed; tsc + vitest
- [ ] Commit
