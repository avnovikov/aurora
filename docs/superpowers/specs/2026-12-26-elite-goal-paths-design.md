# Goal paths for elite skills

[Issue #443](https://github.com/avnovikov/aurora/issues/443). Status: rule and paths approved on 2026-12-26. The safety fix is PR #444; everything else is built on top of it.

## Decision

When someone picks an elite goal they are not ready for, Aurora keeps the goal and trains the prep. Each elite skill gets an explicit, sourced path. The main slot is the athlete's current rung on that path, and never a harder one.

## What is wrong today

Measured on `dev` at 7fa527f with no training history: one skill block per plannable elite move, at each plan level.

1. **Variety can pick a harder move.** `workingStep` (`src/plan/ladderSteps.ts`) sorts by distance from the wanted level in both directions, then skips moves already used in the block. A Beginner Full Planche block is Planche Lean, Tuck Planche, Full Planche.
2. **Ladders without a bottom.** The front lever ladder starts at an advanced move. The flag and ring cross ladders hold only elite moves.
3. **Plan level alone unlocks a harder move.** `shouldAdvanceProgression` returns true for an advanced or elite effective tier, and the plan level sets that tier when nothing is logged. At plan level Advanced, Tuck Planche advances with no logged work.
4. **Links skip rungs.** Tuck Planche's `harderId` is Full Planche although Full Planche's `easierId` is Straddle Planche. Straddle Planche has no `harderId`. One-Arm Pull-Up sits after Muscle-up, and One-Arm Push-Up after Clap Push-Up.
5. **The goal does not shape the day.** The other slots are the generic area recipe. All four planche goals give the same main moves at Elite.

Fixing only the block builder is not enough: causes 3 and 4 act later, when session rules run.

## Evidence

The yardstick is the public [Overcoming Gravity 2 charts](https://stevenlow.org/wp-content/uploads/2017/02/OG2ChartsPrint.pdf) (Steven Low), which place skills on one scale of levels, 1 to 17. They are one coach's expert ordering, not a study. "L5" below means chart level 5. Moves the charts do not cover rest on coaching sites and are marked.

Aurora's `elite` label covers chart levels 4 (ring dip, L-sit pull-up) to 17 (Maltese). It is too coarse to order a path, so paths are explicit lists.

## The paths

**Bold** = missing from the Library. Confidence: high = the charts give the order; medium = coaching sites agree on the order; low = not validated.

| Goal | Path, easiest first | Confidence |
|---|---|---|
| Straddle and Full Planche | Crow Pose L3 → **Straight-arm frog stand** L4 → Tuck L5 → **Advanced tuck** L6 → Straddle L8 → **Half-lay / one-leg** L9 → Full L11 | High |
| Planche Push-Up | Tuck Planche → **Tuck planche push-up** L6 → **Advanced tuck planche push-up** L8 → **Straddle planche push-up** L10 → Planche Push-Up L14 | High |
| Full Front Lever | Scapular pull-up → Pull-up L3 → Tuck L4 → **Advanced tuck** L5 → **Straddle** L6 → **Half-lay / one-leg** L7 → Full L8 | High |
| Front Lever Row, Front lever pull-up | Tuck Front Lever → **Tuck row** L5 → **Advanced tuck row** L6 → **Straddle row** L8 → full row L10 | High for the row; the pull-up is assumed equal |
| Back Lever (a prerequisite, not elite) | German Hang L1 → Skin the Cat L2 → Tuck L3 → **Advanced tuck** L4 → **Straddle** L5 → Full L7 | High |
| Human Flag | Side Plank and Pull-up → **Tuck flag** L5 → **Advanced tuck flag** L6 → **Straddle flag** L7 → Full L8 | High from the tuck; medium below it |
| Iron Cross | Ring Support Hold L1 → **Turned-out ring support** L2 → prerequisites below → **Assisted cross** L9 → Iron Cross L10 | High |
| Maltese Cross, Maltese Push-Up | Full Planche path → goal; the cross also needs Iron Cross. Maltese hold L17 | High that it follows Full Planche; low for the steps between |
| Muscle-up, Ring Muscle-Up, Kipping | Pull-up L3 and Dip L3 → Explosive Pull-Up → **Muscle-up negative** L3 → muscle-up (kipping L4, rings L5, strict bar L7) | High for the levels; medium for the prep |
| One-Arm Pull-Up | Pull-up → Archer Pull-Up → **One-arm negative** L8 → One-Arm Pull-Up L9 | High |
| One-Arm Push-Up | Standard → Diamond → Archer Push-Up → **Elevated one-arm push-up** L5 → One-Arm Push-Up L6 (L8 with feet together) | High |
| Deficit and Freestanding Handstand Push-Up | Pike → Box L2 → **Wall handstand push-up negative** L3 → Wall L4 → Deficit L5 → Freestanding L7 | High |
| 90-Degree Handstand Push-Up | Freestanding Handstand Push-Up path, plus Tuck Planche → goal | Medium |
| Press to Handstand, Straight-Arm Press | Wall handstand hold and Straddle L-Sit → **Wall press negative** L5 → **Elevated straddle press** L6 → Press L7 → Straight-Arm Press from L-sit L8 | High |
| Manna | Tuck L-sit L1 → L-Sit L3 → Straddle L-Sit L4 → V-Sit L6 → **High V-sit** L9 to L12 → Manna L13 | High |
| Dragon Flag | Hollow body hold → Lying Leg Raise → **Tuck dragon flag** → **One-leg or straddle dragon flag** → Dragon Flag | Medium |
| Dragon Squat | Bulgarian split squat → Shrimp squat → Pistol squat L4 → **Elevated dragon squat** → Dragon Squat | Medium |

That is 29 new moves.

**Iron Cross prerequisites.** The charts shade these as recommended first: Full Back Lever, Half-lay Front Lever, Advanced tuck planche on rings, turned-out ring dips at 75 degrees, handstand push-ups on ring straps, and a straddle press from L-sit. The Iron Cross path gates on the ones Aurora has a path for: back lever, front lever, planche and press.

**Where sources disagree.** The charts put the straddle front lever before the one-leg; several coaching sites put one-leg first. Coaches also disagree on whether a V-sit is needed before a manna. The design follows the charts in both cases. Planche Lean is not in the charts, so it is supporting work and not a rung.

**Not validated.** Victorian Cross has no chart position; it is rated harder than Maltese in the gymnastics code according to secondary sources. Tiger Bend and Japanese Handstand had no reliable path. The Japanese Handstand entry also lists rings as required equipment, which needs checking. These three get the ceiling rule and the honest label, and their main slot trains the nearest validated path (cross, freestanding handstand push-up, handstand).

**Not skills.** Ring Dip, L-Sit Dip and L-Sit Pull-Up already have their steps. The other elite pull-up, dip and push-up variations (typewriter, towel, Korean dip and so on) are hard versions of an ordinary ladder. They keep that ladder and gain the ceiling.

Sources for moves outside the charts: [FitnessVolt one-arm pull-up](https://fitnessvolt.com/one-arm-pull-up/), [antranik.org support hold](https://antranik.org/support-hold/), [calisthenicsworld.org dragon flag](https://calisthenicsworld.org/best-calisthenics-core-exercise-dragon-flag/), [FitnessVolt dragon squat](https://fitnessvolt.com/dragon-squat-guide/), [Berg Movement 90-degree push-up](https://www.bergmovement.com/calisthenics-blog/90-degree-push-up-tutorial), [CrossFit ring training](https://www.crossfit.com/essentials/crossfit-ring-training-part-3). The pages behind the coded paths and standards were then opened and read; the sources used for each move are in `tier-research.json`. Four sites could not be read (mpcalisthenics, yahoo, gmb.io, dragondoor), so nothing rests on them. No page gave numbers for the straight-arm frog stand, the wall handstand push-up negative or the advanced tuck and straddle front lever rows: their standards are derived from a neighbouring step by the #262 rule.

## Approaches considered

1. **Extend the ladders in `families.ts`.** Smallest change, but name-matched ladders cannot say "Iron Cross needs a back lever and a planche", and crow pose already belongs to another ladder.
2. **Explicit goal paths (chosen).** One reviewable data file; the planner reads it for skill goals only. Area days keep the ladders.
3. **A numeric level on every Library move.** Would replace the five difficulty labels everywhere. Too wide for this problem.

## Design

### Data: `src/data/goalPaths.ts`

A goal path has a goal id, ordered rung ids, supporting move ids, prerequisite goal ids, and sources with a confidence. No doses live here. A test rejects unknown ids, cycles, a path whose first rung cannot be given to a beginner, and a rung harder than the goal.

### Current rung: `src/plan/goalRung.ts`

- A rung is **owned** by the existing readiness rule (`shouldAdvanceProgression`: two sessions at standard, or a best at the advanced standard), read from logged results or a level the athlete set on that move. The plan level does not count.
- The current rung is the one after the highest owned rung, or the first rung when none is owned.
- If gear, joints or exclusions rule a rung out, use the next lower one that is allowed.
- If a prerequisite is unmet, the main slot trains that prerequisite's current rung.

An experienced athlete with nothing logged starts at the first rung. The slot says so and points to setting a level on the move in the Library, which moves them up at once.

### The block

| Day | Main slot |
|---|---|
| A | Current rung |
| B | The rung below, or the current rung when there is none |
| C | Current rung again, or a second unmet prerequisite at its own current rung |

Two of the other slots become supporting moves for the goal (for planche: Planche Lean, Pseudo Planche Push-Up). The rest stay on the area recipe at plan level, so a push goal still includes pulling. Supporting moves obey the plan level.

For every other block, `workingStep` stops picking above the working move for variety: B and C repeat a move before they go harder.

### Session rules

Advance and stall follow the goal path when the slot belongs to one, and use the same ownership rule. Broken `harderId` links are corrected so ordinary days cannot skip a rung either. Declared plan level stops triggering an advance anywhere.

### Labels

"Toward Full Planche: Tuck Planche", with the next rung and what unlocks it, taken from the move's own standard. When the current rung is the goal, the label is the goal's name.

### Library moves

Each new move needs a name, cues, muscles, joints, equipment, description with sources, standards and a doodle. Standards follow the #262 method: two independent sources, else the ×1.2 rule from a named parent. Doses come only from those standards.

Two existing limits matter. German Hang and Skin the Cat have no standards, so the planner cannot give them; they need a hold or rep band. The planner also excludes band moves, so the assisted cross uses foot assistance.

## Decisions made while building

- **Path-only moves.** The 29 new moves, Skin the Cat and German Hang are never picked for an ordinary day, for variety or as an automatic substitute. They appear on a goal path or when picked by hand, so ordinary days keep their moves.
- **Evidence partway up.** Results or an own level at the intermediate standard on a step make it the current step, even with nothing logged below it. The athlete is already past the steps before it.
- **A prerequisite that cannot be trained** (no gear, a bad joint) is not skipped. The main slot stays on the step before the one that asks for it.
- **Half-lay** means straight hips and bent knees in Aurora's text. Fitloop uses the name for bent hips.
- **Published standards can disagree.** Four new pairs have an easier step whose own source asks for more than the next step's does. Neither side is changed to fit; `researchedStandards.test.ts` lists them as data questions.

### Buttons and screens

Everything that names or changes a step reads the same path:

| Where | Behaviour |
|---|---|
| Library "Generate plan" and "Add to the plan" | Start at the current step |
| Progress | Shows the current step, the next one and the steps left, prerequisites included |
| Easier (plan and workout) | The step just below, even if already owned. The slot keeps it for that day |
| Swap (plan and workout) | Equal and easier moves first. A later step, or a goal not reached yet, comes last |
| Never again | The step below on the path, never a goal not reached yet |
| A move excluded, or its gear removed, after the block was built | Planned as the step below |
| A day saved before goal paths, with a goal move ahead of the athlete | Planned as the current step, unless the athlete picked the move |
| "Add to the plan" when no step fits the gear, joints and exclusions | Says so and adds nothing |

An ordinary slot never advances into a path-only step; it holds instead. Supporting moves hold for the block, so they cannot run ahead of the goal's own slot. A goal without a path (Tuck Planche, Pull-up) keeps its ladder, but its main slot is never harder than the goal. Pain on the day never swaps to a harder move when an equal or easier one exists.

## Delivery

1. **Safety fix** (PR #444): the ceiling, plan level no longer advancing a move, corrected links, honest labels.
2. **Paths, engine, buttons and all 29 moves** in one PR on top of it. The paths share steps and prerequisites (the cross needs the levers, the planche and the press), so splitting them would leave goals starting too high in between.

## Testing

- Audit test: every plannable elite goal × every plan level × days A, B, C, through `planSession`, with no history and with a history at each rung. No main slot is above the current rung.
- B is never harder than A.
- Plan level alone never changes the rung; logging the standard does.
- Path data checks as above.
- Existing block, continuation and C-day tests stay green.
