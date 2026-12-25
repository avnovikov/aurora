# Today — Light day start + next queue starts

**Status:** approved for implementation (2026-11-30)  
**Desk:** `.desk/out/20261130-1213-today-light-day/` (final mock)

## Intent

On Today, after sleep (required) and optional pain, the athlete chooses **how to start** with four actions. Connect / pulse stays at the top of the check-in panel.

## Actions (thumb stack)

1. **Start {dayTitle}** — larger accent CTA. Plans and starts the session shown as Next up (queue head or override), full readiness rules (poor sleep / deload still lighten).
2. **{dayTitle} Light day** — quiet secondary. Same session as (1), but force light-day dose (`lightenPlannedSession` / same ~0.6× sets, +1 RIR, no advance) even when sleep is Fair/Good. Not a toggle; it starts the session.
3. **Then 2 · {dayTitle}** — quiet. Starts the next planned queue day (upcoming[1]) at full readiness dose for that template (set schedule override to that day, then start like Start).
4. **Then 3 · {dayTitle}** — quiet. Same for upcoming[2].

If fewer than two later days exist, omit the missing Then buttons. Sleep gate disables all start actions until sleep is chosen.

## Footer

Muted one-line-each legend (block letters from `generateBlock`):

- **A · Working day** — your current clean step on each ladder.
- **B · Easier day** — one rung easier, so the same areas load with less strain.
- **C · Focus day** — the goal (or weakest) ladder first, with different moves from A and B when you have them.

No helper under the Light day button. Coming-up list may stay or shrink later; Then buttons are the primary way to jump to the next two planned days. “Train something else today” remains for other templates.

## Visual

Rassvet roles; accent fill only on Start; Light day / Then buttons use quiet border (controlEdge), radius 4. Mock: Android CSS **412×915**.

## Acceptance

- [ ] Connect row still present above sleep.
- [ ] Four actions as above; Start taller / accent; others quiet.
- [ ] Light day starts the current Next-up session with `lightDay: true` doses when sleep would not already lighten.
- [ ] Then 2 / Then 3 start those queue templates (override + session).
- [ ] A/B/C sentences at bottom of Today when a session is shown.
- [ ] Focused Vitest for check-in / lighten / start wiring as needed.
