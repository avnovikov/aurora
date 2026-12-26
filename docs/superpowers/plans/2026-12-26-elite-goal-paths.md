# Elite goal paths: implementation plan

Spec: `docs/superpowers/specs/2026-12-26-elite-goal-paths-design.md`. Issue #443. Executed inline, test first.

**Goal:** an elite goal trains the athlete's current rung on a sourced path, and nothing harder.

**Architecture:** `src/data/goalPaths.ts` is the only place a path is written. The catalogue build reads it for `easierId` / `harderId`; the block builder and the session planner read it for slots with a goal. Existing dose, readiness and variety rules are reused.

## Constraints

- No invented sets, reps, rest or readiness thresholds. Doses come from library standards through `applySkillDoseForContext`.
- Standards for new moves follow the #262 method and live in `tier-research.json`; the generated files are never edited by hand.
- Plan level never unlocks a rung. Logged results, or a level set on the move itself, do.
- PRs target `dev`. No merge without an explicit request.

## PR 1: safety fix (`bug/443-plan-ceiling`, base `dev`)

1. **Ceiling.** `workingStep` in `src/plan/ladderSteps.ts`: the working move is chosen without `avoid`; alternatives must not be of a higher difficulty; when none is free, repeat the working move. Test: every elite target × plan level × day, main slot never above day A's difficulty (`tests/plan/eliteGoalCeiling.test.ts`).
2. **Plan level is not evidence.** `shouldAdvanceProgression` in `src/rules/skillDose.ts` ignores `planTier`. Test: Tuck Planche at plan level Advanced stays; with a logged advanced hold it advances.
3. **Links.** `CURATED_LINKS` in `src/data/enrich/curatedLinks.ts`, applied before source links: Tuck → Straddle → Full Planche; Tuck → Full Front Lever → Row; Archer → One-Arm Pull-Up; Archer → One-Arm Push-Up.
4. **Label.** `goalSlotLabel(goalName, isGoal)` in `src/plan/goalLabel.ts`: "Toward Full Planche", or the goal's name when the slot is the goal. `planSession` relabels when a session rule changes the move.

## PR 2: library and goal paths (`feature/443-elite-goal-paths`, base PR 1)

1. **29 moves** in `src/data/ntc/skillProgressions.ts`, with rows in `tier-research.json`, `equipment-audit.tsv` and `descriptions/batch-14.json`. German Hang and Skin the Cat get usable bands. `families.ts` ranks each rung separately, so a result on one rung is not copied to a harder one.
2. **Paths** in `src/data/goalPaths.ts`:
   `interface GoalPath { goalIds: string[]; rungs: string[]; requires?: string[]; support: string[]; confidence: "high" | "medium" | "low"; sources: string[] }`.
   Test: ids exist and are plannable, no cycles, rungs do not repeat, a beginner can be given the first rung, links in the catalogue follow the path.
3. **Current rung** in `src/plan/goalRung.ts`: `currentRungs(goalId, ctx): GoalRung[]`, each `{ exerciseId, belowId?, nextId? }`, unmet prerequisites first.
4. **Block and session.** `generateBlock` fills the lead slot from `currentRungs`, adds up to two supporting moves, and stores `goal: { id, step }` on the slot. `planSession` uses the path's neighbours for that slot's advance and stall.
5. **Audit test:** every elite goal × plan level × day through `planSession`, with no history and with a history at each rung.
6. **Doodles** for the 29 moves, drawn and then reviewed independently.

## Checks before each PR

`npx vitest run`, `npm run smell`, `npm run build`, `npm run test:ui`, and a before/after comparison of planner output for seed days, which must not change.
