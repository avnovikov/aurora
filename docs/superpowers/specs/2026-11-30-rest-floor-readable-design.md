# Rest screen readable from the floor

**Issue:** #318
**Base:** `bug/317-rest-screen-a11y` (#322), then `dev`
**Design review:** Desk Studio job `20261130-0859-rest-screen-review` (current screen 5.4/10; approved mock-up 8.6/10)

## Goal

During a rest the phone is usually propped on the floor or a bench 1–2 m away and the athlete is breathing hard. From there they must be able to read, without leaning in, how long is left and what comes next — both the number and the next-move doodle — and start early with one thumb.

The rest screen does not need to mirror the work screen slot for slot (owner, 2026-11-30). Floor readability wins.

## Layout (phone, 390×844)

```
ELAPSED 0:23                     LEFT 21:39     ← values muted, 16px, during rest
▬▬ ▬▬▬▬▬▬ ▬▬ ▬▬ ▬▬ ▬▬
1 of 4 · Push                                   ← no "next <block>" during rest

REST                                            ← h1, eyebrow look
74 s                                            ← 186px Condensed 700, accent, fixed digit box
                                  ┌──────┐
Wall push-up                      │doodle│      ← doodle ≈208px tall, tight crop, 5px line
Set 2 of 4                        └──────┘      ← name 32px Condensed 600; set 16px muted;
                                                   column bottom-aligned with the doodle
[cue line 1 ]                                   ← always two lines reserved (role=status)
[cue line 2 ]
─────────────────────────────────────────────── bottom bar
[−]         12 reps           [+]               ← stepper (work rest only)
[            Start set 2             ]          ← 56px; "Start now" on station gaps
or swipe left
                                     [Strap]    ← pulse line hidden after the warm-up
```

## Decisions

| # | Decision | Source |
|---|---|---|
| 1 | Seconds 186px (on the 1.25 scale; ~24 mm on a phone, readable at 2 m). Countdown is the one accent. | review |
| 2 | Doodle ~208px tall. On rest only, the SVG is cropped to its drawing (no square widening) and every stroke is drawn at 5px on screen (`vector-effect: non-scaling-stroke`), so any doodle stays legible at 2 m. Work and library doodles are unchanged. | owner + review |
| 3 | Move name (sentence case) and set line sit left of the doodle as its caption; no "next" prefix — the "Rest" heading carries it. Gaps show the station name only. | review |
| 4 | Cue slot always reserves two lines, so nothing moves when a cue appears. | owner (reverses the go-on spec's out-of-scope item) |
| 5 | When "You seem rested, mate. Want to go on?" shows, the accent moves from the seconds (→ muted) to the Start button (accent fill). Not on the extension line. | review |
| 6 | Stepper ("− 12 reps +", value in foreground) moves to the bottom bar above Start; it is disabled in the last 5 s. | owner |
| 7 | Pulse line (the chip "Pulse: …") hidden once the warm-up is over, on every screen. The strap keeps reading; rest heart-rate rules unchanged; Strap stays in the bar; problem status messages still show. | owner |
| 8 | Header during rest: elapsed/left values muted at 16px; block line drops "next <block>". | review |

## Modules

- `src/doodles/renderSvg.ts` — export `tightViewBox(spec)` (drawing + padding, not widened)
- `src/doodles/doodleMarkup.ts` — `doodleMarkup(id, title, { tight })` swaps in the tight viewBox
- `src/ui/sessionChalk.ts` — rest hero, rest bar actions (stepper + Start + hint), pulse chip gate, `session--rest` class
- `src/ui/sessionChalkStrip.ts` — no "next" block during rest
- `src/ui/sessionRest.ts` — go-on accent flag, stepper lock in the last 5 s
- `src/styles/session.css` — sizes, reserved cue, go-on swap, header mute
- Tests: `tests/ui/sessionRestFloor.test.ts` (new), updates to rest tests and e2e helpers

## Out of scope

Landscape layout, haptics, new voice lines, the work screen.
