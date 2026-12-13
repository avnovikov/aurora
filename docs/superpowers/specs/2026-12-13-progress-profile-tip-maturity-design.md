# Design: Progress level profile — tip maturity (#395)

**Status:** approved for implementation (2026-12-13)  
**Issue:** #395  
**Related:** `2026-11-30-progress-profile-decay-design.md` (#333 tips + Body decay), `2026-12-12-progress-profile-day-delta-design.md`

## Intent

Keep tip / weighted-median “By pattern” aggregation. Stop a brand-new soft higher rung from stealing the family tip (and yanking continuum / day-delta) until it has been trained on enough distinct days — Heft-style quarantine of new work.

## Evidence (product practice)

| Finding | Source |
|---|---|
| New exercise waits before joining muscle-group / overall level | Heft: three training days |
| Capacity reads from robust high evidence, not raw newest soft logs | fitn3s: best-of-recent + 75th percentile (not plain mean) |
| Calisthenics “where I am” = current progression tip | RR / Overcoming Gravity coaching model |

Mean continuum across tips (#393) was tried and rejected: tip is the right story for ladders; damp **new** tips instead.

## Decisions

| Topic | Choice |
|-------|--------|
| Aggregate | Unchanged: weighted median of tip tiers; within-% / continuum = mean among votes at that median tier |
| Maturity | Prefer highest-rank tip with **≥ 3 distinct History calendar days** that have a logged set (`completedReps > 0`) on that exercise |
| Fallback | If no mature tip in the family among Body-fresh candidates, use today’s tip (max rank) |
| Off-ladder | Unchanged (each Body-fresh off-ladder move still votes); maturity applies inside ladder families |
| No History | Treat all candidates as mature (tests / empty log) |
| Day key | Same helper as day-delta (`dayKeyOf`; device-local in app, UTC in tests) |
| Cousin / Body decay | Unchanged (#333) |

## Behaviour

1. Body-fresh candidates → cousin collapse (as today).
2. Per family: among remaining members, take mature ones; if any, tip = highest rank among mature; else tip = highest rank among all.
3. Score tip votes with Body `sessionAgeWeight` as today.
4. `buildLevelProfile` / day-delta inherit via `collectProfileVotes({ history, dayKeyOf, ... })`.

## Modules

| Area | Change |
|------|--------|
| `src/progress/profileVotes.ts` | Tip maturity pick; optional `history` + `dayKeyOf` |
| `src/ui/progressView.ts` | Pass `loadHistory()` + local day key into `buildLevelProfile` |
| `src/progress/profileDayDelta.ts` | Pass history / day key into prior + current profile builds |
| Specs | This doc; note on #333 |
| Tests | Mature tip kept over new higher rung; fallback when none mature |

## Out of scope

- Body Overall decay λ
- Mean continuum across tip votes
- Quarantining off-ladder single votes
- Changing day-delta latest-day gate
