# Raise-only re-dose of queued plan days

**Status:** implementing (2026-12-10)  
**Date:** 2026-12-10  
**Issue:** #367  
**Related:** `2026-11-30-cousin-tier-sync-design.md`, `2026-11-19-plan-level-from-performance.md`, `scripts/redose-device-plans.mjs`

## Intent

After the athlete proves a higher level (PBs / `loggedTier`, including weighted cousins), **upcoming queued plan days** must not stay on stale lower doses. Example: lunges / step-ups later in the queue should dose at the tier already earned on related lunges earlier in the week — not a leftover beginner prescription from when the block was generated.

## Decisions

| Topic | Choice |
|-------|--------|
| When | After every **completed session** (once history + memories are saved), and when **Plan opens** |
| What | Recompute dose on each **non-pinned** work slot of every **queued** day |
| Policy | **Raise-only** — never lower planned reps; never ease RIR |
| Dose rule | `applySkillDose` with **`provenBestFloor: true`** (tier band, then never below `bestReps`, then caps / prescription) |
| Cousins | Rely on existing `syncCousinLoggedTiers` via `loadMemories` / `recordBestReps` — no new family graph |
| Move choice | **No** swapping exercises; numbers only |
| Caps | Unchanged (`REP_CAP` / hold caps still win above the floor) |

## Behaviour

1. Build the working memory map (load + cousin sync as today).
2. For each day id on the plan queue (order irrelevant):
   - Skip days without slots; skip **pinned** slots and slots without catalogue standards (tierless / care as today).
   - Let `next = applySkillDose(currentDose, exercise, memory, { provenBestFloor: true }).dose`.
   - Apply only when raise-only:
     - `next.reps > current.reps`, or
     - `next.reps === current.reps` and `next.targetRir > current.targetRir` is **not** a raise of difficulty toward failure — RIR must not decrease (get closer to failure) unless reps also rise; prefer: apply if `next.reps > current.reps`, or same reps with `next.targetRir >= current.targetRir` only when reps rose…  
     - **Simplest raise-only rule:** apply if `next.reps > slot.dose.reps`; if reps equal, leave RIR unchanged; never apply if `next.reps < slot.dose.reps`.
3. If any slot changed, `savePlanDays` for the touched days.
4. Plan open also keeps `maybeRaisePlanLevelForQueue` (level raise is separate).

### Session hook

After evaluation save persists history and memories (`app.ts` / session completion path that already calls `appendHistory` + memory saves), call the same pure helper with the current queue + plan days.

### Plan open hook

In `planView` render/load path next to `maybeRaisePlanLevelForQueue`.

## Modules

| Area | Change |
|------|--------|
| `src/plan/redoseQueuedDays.ts` (new) | Pure `redoseQueuedDays({ queue, days, memories, graph, now }) → { days, changes }` |
| `src/ui/app.ts` (or session completion) | Call after session saved |
| `src/ui/planView.ts` | Call on Plan open |
| Tests | Raise when tier/PB demands more reps; never lower; skip pinned/tierless; cousin-raised tier lifts unweighted slot; caps still bind |

## Out of scope

- Regenerating which moves appear on a day  
- Changing `REP_CAP` / standards / cousin link rules  
- Manual “Refresh doses” control  
- Lowering doses after a hard session rating  

## Acceptance criteria

- [ ] GitHub issue + worktree from `origin/dev`; PR to `dev`
- [ ] Completing a session that raises `loggedTier` / `bestReps` (incl. via cousins) raise-only updates later queued slots before the next session
- [ ] Opening Plan runs the same pass
- [ ] Never lowers a planned rep count
- [ ] `provenBestFloor` used; caps still apply
- [ ] Focused Vitest; then redose device queue with the new helper / script

## Why this shape

Queued days are a snapshot at generate time; memory moves on every log. Re-dosing numbers (not reshuffling the week) fixes stale prescriptions without surprising move swaps. Proven-best floor keeps doses from sitting below a PB the athlete already hit on that move, while cousin tier sync covers weighted ↔ unweighted lunges/step-ups.
