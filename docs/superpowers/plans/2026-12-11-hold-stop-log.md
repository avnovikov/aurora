# Hold Stop + log Implementation Plan

> **For agentic workers:** TDD; PR to `dev`; issue **#369**.

**Goal:** Work holds stay on the attempt at 0; Stop pastes elapsed into log; Log/Failed commit log seconds then rest.

**Architecture:** Extend `sessionWorkHold` (count-up, `stop()`); chalk log row + Stop; controls use log seconds for holds; remove auto-`completeSet` from `sessionView`.

**Tech Stack:** TypeScript, Vitest, existing session chalk/controls.

## Task 1: Work-hold runner

- [ ] Rewrite tests: no auto-complete; hold_done at 0; count-up display; `stop()` returns elapsed and freezes
- [ ] Implement `sessionWorkHold.ts`
- [ ] Commit

## Task 2: Chalk + controls + view

- [ ] Hold markup: live hero, quiet log stepper, Stop button
- [ ] Wire Stop; Log/Failed/swipe use log seconds for holds; Failed stop+pastes if running
- [ ] Drop timer `onComplete` → `completeSet`
- [ ] Update hold Failed / work-hold e2e expectations
- [ ] Commit
