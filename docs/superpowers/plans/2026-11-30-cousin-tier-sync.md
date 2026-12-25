# Cousin tier sync Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Raise-only sync `loggedTier` across weighted/unweighted cousins so loaded PBs stop leaving unweighted plan doses at beginner.

**Architecture:** Pure helper builds the cousin cluster from `weightedId` + reverse map, then raises every member to `max(loggedTier)`. Hook after `recordBestReps` and once at the end of `loadMemories`.

**Tech Stack:** TypeScript, Vitest, existing `ExerciseMemory` / `EXERCISE_GRAPH` / `refreshSkillTier` / `maxOf`.

## Global Constraints

- Raise-only; never lower `loggedTier`
- Transfer tier label only — never copy `bestReps`
- No planner preference for weighted moves
- PR targets `dev`; closes #327

---

### Task 1: `syncCousinLoggedTiers` helper

**Files:**
- Create: `src/progress/cousinTierSync.ts`
- Test: `tests/progress/cousinTierSync.test.ts`

**Interfaces:**
- Produces: `syncCousinLoggedTiers(memories, options?: { seedId?: string; graph?: Readonly<Record<string, { weightedId?: string }>>; now?: Date }) => Record<string, ExerciseMemory>`
- When `seedId` set, sync only that cousin cluster; when omitted, sync every cluster that appears in memories/graph links.

- [ ] **Step 1: Write failing tests** for: weighted elite raises unweighted; many-to-one; never-lower; no-op without cousins
- [ ] **Step 2: Run tests — expect FAIL** (module missing)
- [ ] **Step 3: Implement helper**
- [ ] **Step 4: Run tests — expect PASS**
- [ ] **Step 5: Commit**

### Task 2: Hook `recordBestReps` + `loadMemories`

**Files:**
- Modify: `src/session/history.ts`
- Test: `tests/session/loadMemories.test.ts` (backfill); extend or add `tests/session/recordBestReps.cousin.test.ts`

- [ ] **Step 1: Failing integration tests** (weighted PB on load raises step_up; recordBestReps on weighted raises step_up)
- [ ] **Step 2: Wire helper into history**
- [ ] **Step 3: Run focused Vitest — PASS**
- [ ] **Step 4: Commit**
