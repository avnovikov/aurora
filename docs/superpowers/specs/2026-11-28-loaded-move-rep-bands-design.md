# Loaded-move rep bands

Status: design approved 2026-11-28. Implementation not started.
Extends: [`2026-11-21-researched-tier-standards-design.md`](2026-11-21-researched-tier-standards-design.md) (#262).

## Problem

About **126** Library moves are explicitly tierless (`standardsSource.kind === "none"` / researched `not_max_test`). Of those, most **externally loaded work moves** (kettlebell, dumbbell, weighted, goblet, renegade, bent press) have no five-tier strip even though athletes and coaches still talk about max clean reps at a working bell.

#262 correctly excluded load-dependent moves from *bodyweight* max-rep research. The product decision here is different: **give them the same max-clean-rep band as other work moves**, assuming a self-selected working-weight bell.

Today the catalogue is also inconsistent:

- ~15 loaded moves already have bands (often low-confidence chains off a **bodyweight** parent, e.g. Alternating Kettlebell Press ← pike push-up).
- ~44+ kettlebell / dumbbell / weighted work moves are tierless.
- A few loaded moves are mis-typed (e.g. `Kettlebell Swings` as mobility with no effort), so they never reach the researched table path.
- Hang cleans sit on generic **hold** bands (15/30/60/90/120), which is the wrong effort.

## Goals

1. Every in-scope **externally loaded work move** has a five-tier max-clean-rep band (novice → elite) on the existing Library standards strip.
2. Numbers come from research into `tier-research.json`, rebuilt through the existing `npm run standards:researched` pipeline — not a second standards system.
3. Drills, mobility activations, and plyometric loaded moves stay `not_max_test`.
4. Mis-typed catalogue rows (swings, etc.) get correct pattern/effort so bands can apply.

## Non-goals

- Load-in-kg standards, Endura-style 1RM tables, or timed kettlebell-sport (GS) rank UI.
- New dose rules unique to kettlebells (contacts / load progression).
- Re-banding unloaded plyos, activation drills, or mobility.
- Reworking loaded→loaded derivation chains unless their **root** is re-researched (then ×1.2 / ÷1.2 recomputes as today).
- Library UI redesign beyond what falling out of `not_max_test` already shows.

## Decisions (locked)

| Topic | Choice |
|---|---|
| Band meaning | Max clean reps at a self-selected **working-weight** bell (same strip as bodyweight) |
| Scope | All externally loaded **work** moves (KB + DB + weighted + goblet/renegade/bent press) |
| Existing bands | Re-research only when the current researched **parent is a bodyweight move** |
| Sources | Prefer ≥2 independent sources; else **one** solid coaching/prescription source mapped to five tiers; else a **pattern coaching composite** |
| Pipeline | Approach 1: update #262 research JSON → rebuild `researchedStandards.ts` |

## Scope

### In scope — add a band

Tierless loaded work moves with `effort: reps` (or mis-typed with missing effort that should be reps), including for example:

- Kettlebell: swings, cleans, presses, push presses, jerks, snatches, rows, deadlifts, floor presses, front/goblet-style squats, windmills (skill-strength, not halo drills), thruster cousins still tierless, etc.
- Dumbbell: deadlift, front squat, hip thrust, lunges, rear lunge, single-leg deadlift, calf raise (if kept as work).
- Other: Goblet Squat, Renegade Row / Alternating Renegade Row, Bent Press, Weighted push-ups, Weighted Step-ups, Double KB Clean and Press, Double KB Front Squat, Front Squats With Two Kettlebells.

Exact id list is the audit snapshot at design time (~48 after drill exclusions); implementation re-audits from `LIBRARY_CATALOGUE` so renames do not silently drop rows.

### In scope — re-research (bodyweight parent)

Replace the band when the researched parent is unloaded, including at least:

- `fedb_alternating_kettlebell_press` ← `hf_19` (pike push-up)
- `fedb_one_arm_overhead_kettlebell_squats` ← split-squat family (bodyweight)
- `wger_1234` Dumbbell Single-leg Hip Thrust — confirm parent; re-research if unloaded

Loaded children that hang off a re-researched root (e.g. Double KB Jerk ← Alternating KB Press) keep their derivation rule; rebuild updates their numbers.

### In scope — catalogue fixes

- `wger_331` Kettlebell Swings, `wger_9` 2 Handed Kettlebell Swing (and similar): set pattern/effort to hinge + reps (not mobility / empty effort).
- Hang cleans on generic hold bands: correct effort to reps (or a deliberate hold only if the move is truly isometric — default reps).

### Out of scope — stay `not_max_test`

- Halo, Pirate Ships, Figure 8, Pass Between The Legs, Wrist Turnover, Open Palm cleans, Single-Leg Balance with Kettlebell Circles.
- Plyo Kettlebell Pushups.
- Unloaded plyos, bird-dog-style drills, band activation already tierless for non-loaded reasons.

## Band meaning (working weight)

Every method note for an in-scope row must state:

> Band assumes a challenging but repeatable working bell for that athlete (roughly an 8–15RM load for presses, rows, and squats; a power bell for swings, cleans, and snatches).

Not: absolute kg at a bodyweight class. Not: 10-minute GS snatch totals.

Timed benchmarks (SFG 100 snatches / 5 min, Simple & Sinister 100 swings) may inform **coaching judgement** when mapping a single source to five tiers, but they are not pasted in as the elite cell.

## Research method

Per in-scope move, same pass shape as #262:

1. Search for max-clean-rep norms or clear progressive-rep coaching at a stated working load.
2. **≥2 independent sources** that agree within ~±25% → `sourced` (average; median-of-three if they disagree, per #262).
3. **One** solid coaching/prescription source → map onto novice…elite; record `nsources: 1` and label the Library source as coaching-mapped (e.g. `Sourced: <publisher>` or `Coaching: <publisher>` — prefer a label the existing `describeStandardsSource` path can show without new UI). Kind in the generated table remains `sourced` or `derived` so `standardsFor` precedence is unchanged.
4. **No usable source** → assign a **pattern coaching composite** from the anchors below; mark `derived` from that pattern’s synthetic/parent anchor (or from the nearest researched loaded sibling via ×1.2 / ÷1.2).
5. Do **not** use pure 1RM-kg tables (StrengthLevel / FitnessVolt load standards) as the five-tier rep strip. Those pages may only support a “this is a strength lift; use the pattern composite” decision.

### Pattern coaching composites (fallback anchors)

Implementation research fills concrete numbers; these are the **families** that must each have one anchor band before variants derive:

| Pattern family | Example moves |
|---|---|
| Two-hand swing | Kettlebell Swings, 2 Handed Swing |
| One-arm swing | One-Arm Kettlebell Swings |
| Clean | Dead clean, hang clean, one/two-arm clean |
| Military / strict press | One/two-arm military press, para/side press |
| Push press / jerk | Push press, jerk, split jerk |
| Snatch | One-arm snatch, split snatch (double snatch derives) |
| Row | One/two-arm KB row, alternating row, renegade |
| Squat (loaded) | Goblet, DB/KB front squat, weighted step-up |
| Hinge / deadlift | KB/DB deadlift, sumo deadlift, SLDL |
| Floor press | One-arm / extended-range floor press |
| Get-up | Already banded TGU styles — leave unless BW-parent rule hits |
| Windmill (strength) | KB windmill, advanced / double windmill |
| Curl / isolation | KB curls, overhead triceps extension |
| Weighted push-up | Weighted push-ups |

## Pipeline

1. Fix mis-typed pattern/effort in the catalogue source or a small enrich override **before** treating those ids as research targets.
2. Edit `docs/superpowers/specs/2026-11-21-researched-tier-standards/tier-research.json` (keep CSV in sync if the build still consumes or diffs it).
3. Add pattern-anchor rows where step 4 needs a parent that is not an existing catalogue move (same `PARENT_OVERRIDES` / method-text conventions as #262).
4. Run `npm run standards:researched` → regenerates `src/data/enrich/researchedStandards.ts`.
5. Leave `standardsFor` precedence and Library strip markup unchanged.

### Planner impact (intentional)

Gaining `standards` makes a move **plannable** again (`isPlannable` requires standards). Dose, advance, and plan-level gates use the new bands like any other work move. Seed-day slots that already hold a formerly tierless move keep the seed slot dose until plans are regenerated.

## Verification

- Extend `tests/data/researchedStandards.test.ts`:
  - In-scope loaded work moves are not `not_max_test`.
  - Drill exclusions remain `not_max_test`.
  - Re-research targets no longer parent to an unloaded move.
- Smoke: swings are hinge + reps in the catalogue.
- Run focused Vitest (`researchedStandards`, `tierDerivation`) and the planner compare script; pin any new variant-order conflicts explicitly (same #262 pinning style).

## Acceptance criteria

- [ ] Audit list of in-scope ids is checked into the research fold or the issue; every id has a researched row with a band or an explicit drill exclusion.
- [ ] No in-scope work move remains `standardsSource.kind === "none"`.
- [ ] BW-parent re-research targets have a loaded or coaching-composite parent (or are themselves sourced).
- [ ] Mis-typed swings expose reps effort and a band.
- [ ] Drill list above stays tierless.
- [ ] `npm run standards:researched` is reproducible; focused tests pass.

## Open implementation notes (not open product questions)

- Exact five-tier numbers are filled during the research pass, not in this design.
- Whether hang-clean catalogue rows need an import-map fix vs enrich override is an implementation choice; behaviour must be reps + band.
- Creating the GitHub issue and a `.worktrees/` branch happens at implementation start per `AGENTS.md`.
