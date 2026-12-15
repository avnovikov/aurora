# Aurora shell tabs

## Scope

The Capacitor Android shell and the web preview share one tab bar. Tab ids and labels are defined in `src/ui/shell.ts` in this order: Today, Library, Progress, History, Body, Plan, Settings.

A **Session** is not a tab. It replaces the shell while a workout runs, then returns to the tab bar.

Screenshots: `docs/help/screenshots/`. First-time walkthrough: [../tutorial/take-your-first-morning-with-aurora.md](../tutorial/take-your-first-morning-with-aurora.md). Local-only health data: [../PRIVACY.md](../PRIVACY.md).

## Tab bar

| Tab | What it shows | Screenshot |
| :---- | :---- | :---- |
| Today | Next plan-queue day; ≈ minutes; pulse status and Connect; sleep check-in (required before Start); optional pain; Start; optional “Train something else today” | [04-today.png](../help/screenshots/04-today.png) |
| Library | Exercise catalogue; search; filters Show / Area & muscle / Level; detail (cues, standards, personal bests, **Logged sets** = last five sessions with reps by set, plan actions / Generate when available) | [02-library.png](../help/screenshots/02-library.png) |
| Progress | Level profile by movement pattern (novice→elite, within-tier %); day delta since last training day; tip maturity; weak-links; current readiness toward Targets (rows open History for that thread) | [06-progress.png](../help/screenshots/06-progress.png) |
| History | Monday-start weeks, newest first: session count and Mon–Sun effort strip (Easy · On target · Difficult · Wiped as 1–4 steps); session cards, newest open; exercise rows with reps per set, avg bpm, PB n or new PB; summary-only sessions show “N sets logged”; a row opens the exercise page and Back returns | [07-history.png](../help/screenshots/07-history.png), [07b-history-week.png](../help/screenshots/07b-history-week.png), [07c-history-exercise.png](../help/screenshots/07c-history-exercise.png) |
| Body | Balance headline and caricature; windows Overall (older sessions fade) / Month / 3 months / Half year / Year; front/back figure by level (Heavy / Moderate / Light / Not trained, dashed); five pairs Push v Pull, Upper v Lower, Front v Back, Squat v Hinge, Abs v Lower back (Even / Mostly X / No X, within 2:1); Consider adding: up to three Library moves for the light side, owned gear only, Back returns with the same window | [08-body.png](../help/screenshots/08-body.png), [08b-body-balance.png](../help/screenshots/08b-body-balance.png) |
| Plan | Ordered queue of upcoming days (not a weekday calendar); Today is the first card; area days and skill paths with Targets; per-exercise Swap / Easier; remake area or skill; reorder; add days; plan level; queued days may raise dose from new PBs without lowering | [03-plan.png](../help/screenshots/03-plan.png) |
| Settings | Sub-tabs You / Gear / Training / App: bodyweight, resting and max HR, injuries, equipment, training defaults, palette, voice | [01-settings.png](../help/screenshots/01-settings.png) |

## Session (not a tab)

| Surface | What it shows | Screenshot |
| :---- | :---- | :---- |
| Session | Warm-up → work → cool-down → rating; elapsed / left; dose; cues; doodle; forward swipe (left) to finish set or station; rest / Get ready; pulse strip; Not for me | [05-session.png](../help/screenshots/05-session.png) |

### Session flow

1. **Warm-up stations** — timed holds with optional **Pause** / **Unpause**; short voiced gaps between stations; **Not for me** can exclude a warm-up move for the rest of the session (substitutes avoid moves already in today’s work).
2. **Get ready (into work)** — after a ramp warm-up, often a longer rest before the first work set (eyebrow Get ready; voice end-cluster when long enough).
3. **Work** — rep sets or timed holds; rest between sets with next-move doodle; pulse strip when a strap is connected.
4. **Cool-down offer** — done screen Start → **10s Get ready** → stretch stations (Pause / Unpause); Skip / End cool-down available.
5. **Rating** — Easy · On target · Difficult · Wiped → returns to the tab bar and advances the plan queue.

### Session controls (on `dev`)

| Moment | Controls |
| :---- | :---- |
| Warm-up / cool-down station hold | Primary **Pause** ↔ **Unpause** (same remaining second); gaps between stations unchanged |
| Before cool-down | After the done offer, **Start** runs a **10s Get ready** rest (voice: Get ready… then 5–1–Go), then the first stretch |
| Timed work hold | Clock can pass 0 without auto-rest; **Stop** freezes and pastes elapsed into the log; **Pause** ↔ **Restart** resets the attempt; **Log set** / **Couldn't finish** / forward swipe commit (and paste a still-running clock when needed) |
| Rep work set | Sticky **Log set**; exercise-body row for Swap, Easier, Skip today, Never again, Couldn't finish, Skip set (exact sticky vs body placement may still shift before the next cut — see open sticky-bar work) |
| Rest voice | Rests ≥10s: Get ready at 10 left; count 5→1 when not timed-next; Go at 0; banter only on longer rests |

## First-run surfaces (before the tab bar)

| Surface | What it shows | Screenshot |
| :---- | :---- | :---- |
| Your setup | Bodyweight, resting/max HR, past injuries; Continue | [01-settings.png](../help/screenshots/01-settings.png) |
| What to train first | Area chips Upper body / Lower body / Core / Full body; Start with this / Skip for now | [01b-settings-area.png](../help/screenshots/01b-settings-area.png) |

## Plan queue terms

| Term | Meaning |
| :---- | :---- |
| Plan queue | Ordered list of day ids; Today runs the first item; completing a session advances the queue |
| Target | Skill end-goal on a path (e.g. freestanding handstand, muscle-up); Plan days train the current step; Progress shows distance toward it |
| Dose | Prescribed sets and reps or hold for a station; may be lightened by sleep, pain, load, or pulse at start; does not replace the Target |
| Easier-step dose | When the planner picks a move easier than your working ladder step, dose it one skill tier below your standing (not as a baby beginner dose on that easy move) |
| Area day | A queue card built for Upper body, Lower body, Core, Full body, Mobility, Joint care, or a skill path aimed at a Target |
| Logged sets (Library) | On exercise detail: at most the last five sessions that included the move, with reps by set like History (`8 / 8 / 7`) |
| Day delta (Progress) | +/− summary of how the level profile moved since the last training day |
| Tip maturity | Soft higher rungs need enough distinct training days before they dominate the pattern tip |

## On-device storage

| Mechanism | Where | Notes |
| :---- | :---- | :---- |
| AuroraSecure | Android Keystore-backed bridge (`window.AuroraSecure`) | Used for sensitive `aurora.poc.*` values in 0.1 |
| localStorage | Browser / unit tests when the bridge is absent | Plaintext; for local preview only |

Common keys include `aurora.poc.profile.v1`, `aurora.poc.planQueue.v1`, `aurora.poc.planDays.v1`, `aurora.poc.history.v1`, `aurora.poc.memory.v1` / `aurora.poc.memory.v2`, `aurora.poc.session.v1`.
