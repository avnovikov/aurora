# Rushing and plateau guards

Issue: #447. Status: **built** in two parts, #447 and #451. "First version" and "Second version" below say where it differs from the proposal. Background: [Full planche training path](../../research/full-planche-training-path.md); articles: [research index](../../research/README.md).

## Problem

Checked on `dev` (63f2816) by running `resolveSlot` with `applySetLogToMemory` and `recordBestReps`. This is the slot logic, not a full generated session.

| Athlete | What the planner does |
|---|---|
| Holds Straddle Planche 16 s once, other sets 5, 2, 1, 1 s to failure | Prescribes Half-Lay Planche, and still does after four more failed sessions |
| Best Tuck Planche is 8 s, does exactly what is prescribed | On Advanced Tuck Planche at session 3 |
| Always one second short of the target, stops before failure | Same hold for 36 sessions, 12 weeks, with no reaction |

Causes:

1. `meetsStandard` accepts one best hold as mastery, for ever.
2. A session is "at standard" when the prescribed dose was met, however small. The Tuck Planche dose can be 2 s.
3. `resolveSlot` checks for moving up before it checks for failure, so an old best beats fresh failures.
4. Only muscular failure below target counts as a stall. Falling short in any other way counts as nothing.
5. The weak-link answer to a stall exists in `resolveSlot`, but `planSession` always passes an empty list, so it never runs.

## Scope

Straight-arm holds first: planche, front lever, back lever and human flag. Their push-ups, rows and the other elite paths can follow once this works.

## Rushing guard

The next rung becomes the main work only when all four are true:

1. **Owned.** In 2 sessions on different days, every set met a dose at least as long as the library's intermediate dose for that rung. For Tuck Planche the intermediate standard is 20 s, the same as GMB's gate; the working dose is 2 s less. A single best hold, or a level set by hand, still sets the starting dose but no longer moves the athlete up.
2. **Time.** At least 6 weeks have passed since the first session on this rung. Sommer puts the first strength gains at about 6 weeks; Antranik keeps a rung for 8–12 and describes "a couple of weeks" as the typical rush.
3. **No fresh failure.** The latest normal session on this rung, and on the next one if it was tried, was not below target. Light and deload days do not count either way.
4. **No sore joint** that the next rung loads (#446).

**Trying the next rung.** Once 1, 3 and 4 are true but the 6 weeks are not up, the session may open with a short try of the next rung, then go back to the owned rung for the main sets. This is GMB's method, and it avoids the opposite mistake of adding seconds "two levels back". The try uses the next rung's lowest library dose and never counts as failure.

## Plateau guard

A steady dose for some weeks is the method, not a plateau. So the guard looks at two different signals:

| Signal | Meaning | Answer |
|---|---|---|
| 2 sessions in a row below target, for any reason except a light day or pain | Too hard now | Step back one rung. Stay there until that rung is owned again; an old best does not send the athlete straight back up. |
| 8 weeks on a rung, at least 16 sessions, not owned, and no better best hold in the last 4 weeks | Plateau | Go through the steps below, one per cycle |

Steps for a plateau, in order:

1. **Recover:** suggest one deload week, using the existing setting, then retest the best hold.
2. **If the retest is below the library's beginner standard:** go back one rung for 6 weeks. Antranik does this for a 12 s tuck.
3. **Otherwise, for intermediate and above:** swap one accessory for the planche family's assistance work: pseudo planche push-ups, planche leans or scapular work (Low). The number of straight-arm sets does not go up.
4. **For beginners:** no extra planche work. Keep the rung and the push-up and dip progressions. Low says his plateau plan is not for beginners or early intermediates.

A plateau never leads to a harder rung.

## What the athlete sees

One line on the exercise, for example:

- "Staying on Tuck Planche: 2 good sessions done, 3 weeks to go. Tendons adapt more slowly than muscle."
- "Back to Tuck Planche: the last two Advanced Tuck sessions were below target."
- "No progress on this hold for 8 weeks. Try a deload week, then test your best hold."

## How it fits the code

- New pure module `src/rules/rungProgress.ts`, `rungSession.ts`, `rungPlateau.ts` and `rungNotes.ts`: takes the exercise, its memory, the logged sessions from history and today's date; returns `stay`, `try_next`, `move_up`, `step_back` or `plateau`, with a reason.
- `resolveSlot` asks it before `tryAdvance` and `tryStall` for exercises in scope. Everything else behaves as now.
- Dates and set results come from the stored history, which already holds them. History keeps 200 sessions, about a year at four a week. Old sessions without set details count for time only.
- The progress page (`chainMap.ts`) and the goal label use the same result, so they never promise a step the planner will not take.
- No new doses: seconds and sets come from library standards.

## Evidence

The rung order is well supported. The numbers are not: no study sets a safe number of weeks or seconds. The 6 and 8 weeks are coaching conventions. The 16 sessions, the 4 weeks without a better hold and the 2 sessions are our own choices. They should be named constants, easy to change.

## Tests

- The three athletes in the table: no early move up, step back after failures, plateau named at week 8.
- An athlete who truly owns the rung moves up at week 6, not before, and gets the short try earlier.
- Light, deload and pain days change neither count.
- The planner audit differs only for the skills in scope.

## Decisions (2026-12-27)

1. Minimum time on a step: **6 weeks**, on every guarded step. Longer times on the harder steps can come later.
2. A level set by hand is **only the start**. Results then move it up or down automatically.
3. Start with **planche and dragon flag**, not the four straight-arm families proposed under Scope.

## First version

Guarded steps, in `src/data/guardedRungs.ts`:

- **Planche:** Crow Pose, Straight-Arm Frog Stand, Tuck, Advanced Tuck, Straddle, Half-Lay, Full. Planche Lean on its own.
- **Dragon flag:** Lying Leg Raise, Tuck, One-Leg, Dragon Flag. The hollow hold before them keeps the usual rules.

Rules, in `src/rules/rungProgress.ts`, `rungSession.ts`, `rungPlateau.ts` and `rungNotes.ts`:

| Event | Result |
|---|---|
| 2 good sessions in a row at a level | Dose goes up one library level, up to advanced |
| 2 poor sessions in a row | Dose goes down one library level; at the lowest level, back one step |
| 2 good sessions at the intermediate dose or more, and 6 weeks on the step | Next step |
| Went back a step | The harder step returns after at least 3 weeks, once the easier one is owned again, at its lowest dose |
| More than 6 weeks without training the step | Its time and sessions start again |
| Light day, deload week, pain, or everything skipped | Counts neither way |

A session is poor when any set fails short of its target, or when half the sets or more fall short.

Results are kept as a small record in the exercise's memory instead of being worked out from history each time. Sessions logged before this change are replayed once from the stored history.

Left for the second version: tries of the next step, more support on a plateau, and the other elite paths.

## Second version (#451)

**Every elite path is guarded,** from its first skill-specific step up. That step is `guardedFrom` in `src/data/goalPaths.ts`. Moves below it, such as pull-ups, dips, archer push-ups and pistol squats, also appear on ordinary days and keep the usual rules. Skills without steps of their own (Victorian cross, tiger bend, Japanese handstand and similar) have nothing to guard.

**Short tries of the next step.** Once a step has its 2 good sessions but not its 6 weeks, the skill day opens with 2 short tries of the next step. They replace one main set.

- Their length is the next step's lowest library standard, for example 2 s for Advanced Tuck Planche.
- They appear as a line on the current step, not as an item of their own, and are not logged.
- There are none on light days, in deload weeks, on the easier day of a block, for a sore joint the next step loads, or when the next step was too hard before.

GMB gives up to 8 sets of 3–5 s. Two is our own, more careful choice.

**Training a step too early never counts.** If a harder step is logged while the step below is unfinished, it counts neither for nor against, and its 6 weeks do not start.

**More support on a plateau.** An athlete stuck at intermediate level or above also gets the path's support moves that are normally above their level, such as Pseudo Planche Push-Up. They replace ordinary moves when the next block is made, so no sets are added.
