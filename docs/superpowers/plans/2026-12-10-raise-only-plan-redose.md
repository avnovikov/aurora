# Raise-only plan re-dose — implementation plan

> **For agentic workers:** TDD. Spec: `docs/superpowers/specs/2026-12-10-raise-only-plan-redose-design.md`. Issue #367.

**Goal:** After session save and on Plan open, raise-only re-dose non-pinned queued generated-day slots via `applySkillDose(..., { provenBestFloor: true })`.

**Architecture:** Pure helper in `src/plan/` (no DOM). UI/session hooks call load → redose → `savePlanDays`. Clean architecture: dosing policy stays in rules; plan orchestration in plan; UI only triggers.

## Tasks

### Task 1: Pure helper + tests
- Create `src/plan/redoseQueuedDays.ts`
- Test `tests/plan/redoseQueuedDays.test.ts`
- Raise when tier/PB demands more reps; never lower; skip pinned / no standards; caps bind; provenBestFloor

### Task 2: Wire hooks
- End of `advancePlanAfterSession` (after replenish)
- Start of `renderPlanView` (with level raise)
- Thin `applyRaiseOnlyRedoseFromStores()` that loads queue/days/memories

### Task 3: Verify + device
- Vitest + smell
- Redose phone with new helper / updated script
