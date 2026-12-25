# Design: Progress level profile — ladder tip, cousins, Body decay

**Status:** amended 2026-12-13 (#395 tip maturity)  
**Issue:** #333 (tips + decay), #395 (mature tip preferred)

## Intent

Progress “By pattern” should reflect **current ladder tips** and **recent work**, not a flat median of every historical squat-family PB. Idle training should let the shown level fall, using the same detraining curve as Body → Overall.

## Evidence (anchors)

Same as Body Overall (`docs/superpowers/specs/2026-11-20-body-overall-decay-design.md`):

| Finding | Source |
|---|---|
| Maximal force: no clear loss in the first **~2 weeks** of cessation | Bosquet et al. 2013, *Scand J Med Sci Sports* |
| Mean strength **−14.5%** over mean **~7.2 weeks** → **~85% retained** | McMaster et al. 2013, *Sports Med* |

Reuse `sessionAgeWeight` / `OVERALL_*` from `src/body/aggregate.ts` — one λ story across the app.

## Decisions

| Topic | Choice |
|-------|--------|
| Ladder | Per family: highest-rank **mature** tip (≥3 History training days) when any exist; else highest-rank Body-fresh tip (#395). Ignore easier connected rungs. |
| Cousins | Never both twins. Prefer the ladder tip. If the tip is absent, the **weighted cousin** of the current (highest trained) rung may stand in |
| Evidence time | Weight by age of `lastSessionAt` (else no vote / weight 0 if missing) |
| Tier of a vote | `effectiveSkillTier` (PB + logged / cousin sync); within-tier % from `withinTierProgress` when `bestReps` exist |
| Aggregate | **Weighted median** of vote tiers (by Body weight); within-% = weighted mean among votes at that median tier |
| Drop floor | Ignore votes with weight &lt; `0.05` (near-zero after long idle) |
| Patterns without family | Moves not on a ladder still vote (one vote each), after cousin collapse |

## Behaviour

1. Collect candidates: memories with training signal + standards + `bestReps`.
2. **Recency gate:** keep only Body-fresh votes (`lastSessionAt` present and weight ≥ 0.05). Applied *before* tip pick so a stale higher rung does not erase a fresher lower tip.
3. **Cousin collapse:** for each `weightedId` pair, keep the unweighted when both are fresh; otherwise the weighted stand-in.
4. **Ladder tip:** group remaining by `familyId`; keep max `rank` among mature tips (≥3 distinct History days with `completedReps > 0`); if none mature, max `rank` among Body-fresh (#395). Off-ladder moves still vote.
5. Pattern row from surviving votes: weighted median tier + weight-aware continuum.

## Modules

| Area | Change |
|------|--------|
| `src/progress/profileVotes.ts` (new) | Tip + cousin filter, Body weight, vote list |
| `src/progress/levelProfile.ts` | Build rows from filtered weighted votes |
| `src/body/aggregate.ts` | Import only (no λ change) |
| Tests | Tip, cousin stand-in, no double count, decay, idle drop |
| Progress copy | Short note that level uses current tips and fades when you stop |

## Out of scope

- Changing Body aggregate math
- Dose / plan generation
- Age-scaled λ
- Rewriting weak-link board (unless it already reads `buildLevelProfile`)

## Acceptance criteria

- [ ] Own GitHub issue (#333); worktree from `origin/dev`; PR to `dev`
- [ ] Easier ladder rungs do not pull down a trained tip
- [ ] Weighted / unweighted: one vote; weighted stands in when tip absent
- [ ] Body curve reused; long idle lowers or removes the pattern row
- [ ] Focused Vitest; `npm run smell` clean on touched paths

## Why this shape

Flat median rewarded catalogue breadth (Wall Sit, easy lunges) over current skill. Tips + cousins match how athletes think about progressions; Body decay matches detraining literature already adopted in-app.
