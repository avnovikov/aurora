# Cool-down lead-in countdown

## Goal

When the athlete taps **Start** on the cool-down offer, give a short **10s Get ready** rest (same voice end-cluster as other rests) before the first stretch — instead of jumping straight into the hold.

## Decisions

- **Duration:** `COOLDOWN_LEAD_IN_SECONDS = 10`.
- **Reuse rest machinery:** phase `rest` + existing `startRest` / `cueSchedule` — not a new timer or hold path.
- **Voice:** standard 10s rest schedule — `get_ready` at 10 left, then **5 → 1**, then `go` at 0. No banter (rest ≤ 30).
- **UI:** same rest hero / big seconds; eyebrow **"Get ready"** (extend detection so this lead-in counts, not only warm-up → work).
- **Once per cool-down start:** only when leaving the done offer via Start. Resume mid–cool-down or advance between stations does **not** replay the lead-in.
- **No cool-down template:** unchanged (done → finish, no offer).

## Behaviour

1. Done screen offers cool-down → athlete taps Start.
2. Session enters a **10s rest** lead-in (not yet `cooldown` station hold).
3. On rest complete (or whatever skip/go-on path rest already supports for this kind of rest), call existing cool-down start + first station hold as today.
4. Inter-station cool-down gaps stay as today (gap rest after a hold, not this lead-in).

## Modules

- `src/ui/sessionState.ts` — constant + helper parallel to `enterWorkAfterWarmup` (e.g. `enterCooldownLeadIn` / return lead-in seconds); `isGetReadyRest` (or sibling) recognizes cool-down lead-in for chalk.
- `src/ui/sessionView.ts` — `onStartCooldown` runs lead-in rest first, then `startCooldown` + `seedAndRunStationHold("cooldown")`.
- `src/ui/sessionChalk.ts` — Get ready eyebrow for the lead-in.
- Prefer **no** changes to `restCue.ts` if the 10s schedule already matches.

## Test contract

- Start from done → `restLeft === 10`, phase rest (or equivalent), **not** first stretch hold yet.
- After lead-in completes → cool-down index 0 station runs.
- Resume / advance mid–cool-down → no second lead-in.
- Chalk / get-ready label covers this rest.
- Existing cool-down offer / persist tests still pass.

## Out of scope

- Changing warm-up → work 75s get-ready.
- Spoken 10–9–… count (rejected; use usual 5–1 cluster).
- Haptics.
- Duration estimate / planned-time accounting for the extra 10s (unless an existing “rest left” total already includes dynamic rests — then follow that pattern only if trivial).
