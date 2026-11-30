# Design: Raise-only tier sync across weighted cousins

**Status:** approved for implementation (2026-11-30)  
**Issue:** #327

## Intent

When an athlete logs on a weighted twin (e.g. Weighted Step-ups at 30 reps), the unweighted cousin (Step-up) must not stay at a beginner plan dose. Weighted and unweighted cousins share a **raise-only `loggedTier`**, so Full body C and other unweighted slots dose at the tier the loaded work already proved.

## Decisions

| Topic | Choice |
|-------|--------|
| What transfers | **`loggedTier` only** (tier label), never raw `bestReps` |
| Strength | Same tier (not tier − 1) |
| Direction | Both ways: unweighted ↔ weighted |
| Many-to-one | One weighted twin may raise every unweighted that points at it |
| Scope | All curated links via `Exercise.weightedId` |
| When | After `recordBestReps`; also on `loadMemories` for existing devices |
| Policy | Raise-only (`max`); never lower |
| Planner | No preference for the weighted move when gear is owned |

## Behaviour

1. After a set updates `loggedTier` on exercise `id`, collect the cousin cluster:
   - If `EXERCISE_GRAPH[id].weightedId` is set, include that weighted id.
   - Include every catalogue id whose `weightedId === id` (or equals the weighted twin above).
2. Let `T` = max of `loggedTier` across the cluster (missing memories count as no tier).
3. For each id in the cluster, if `T` is defined and higher than that row’s `loggedTier`, set `loggedTier = T` and refresh `skillTier`.
4. Do **not** copy `bestReps`. Dose stays `standards[tier] − RIR` per move (then caps).
5. On `loadMemories`, after per-row PB → `loggedTier` reconcile (#289), run the same sync once over all memories so a stored weighted PB backfills unweighted cousins without re-logging.

## Example

Weighted Step-ups (`wger_722`) standards elite floor 30; athlete logs 30 → `loggedTier: elite`. Sync raises `step_up.loggedTier` to elite. Unweighted Step-up standards elite 25 − RIR 2 → 23, capped to 20 → plan ≈ **3×20**, not 3×7.

## Modules

| Area | Change |
|------|--------|
| `src/progress/cousinTierSync.ts` (new) | Reverse map + `syncCousinLoggedTiers(memories, seedId?, graph?)` |
| `src/session/history.ts` | Call after `recordBestReps`; call once at end of `loadMemories` |
| Tests | Step-up weighted→unweighted; many-to-one glute; never-lower; loadMemories backfill |

## Out of scope

- Preferring the weighted move in the plan when gear is owned
- Copying or inventing `bestReps` on the twin
- Changing standards, RIR, or `REP_CAP`
- Family ladder inference changes (`inferTiers`)

## Acceptance criteria

- [ ] Own GitHub issue (#327); implement in worktree from `origin/dev`; PR targets `dev`
- [ ] Logging elite-proving reps on Weighted Step-ups raises Step-up `loggedTier` to elite
- [ ] All `weightedId` cousins covered; many-to-one raises every unweighted parent
- [ ] Existing memories fixed on `loadMemories`
- [ ] Never lowers a higher `loggedTier`
- [ ] Focused Vitest coverage

## Why this shape

#251 intentionally split identities and left evidence transfer out of scope; that produces beginner unweighted doses after strong loaded work. Syncing the **tier** (not reps) respects different standards bands while keeping cousins on the same grade the athlete already earned.
