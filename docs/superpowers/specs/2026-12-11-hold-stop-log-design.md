# Hold Stop + log (no auto-rest)

> **Changed by #457:** Stop only freezes the clock. Log set and the swipe save the Log field as shown. Couldn't finish saves the time held when it is shorter than the field, unless the athlete set the field by hand. Wherever this spec says Stop pastes the elapsed time, #457 applies.

## Goal

Work holds no longer auto-complete into rest at 0. The athlete stays on the current attempt: the live clock can run past prescription, **Stop** freezes and pastes elapsed into the log value, quiet **+/−** edits the log anytime, and **Log set** / **Couldn't finish** commit that value then rest.

Supersedes the auto-complete-at-0 behaviour from #243 / `2026-11-21-work-hold-auto-timer-design.md` for work holds. Warmup / cool-down station holds unchanged.

## Decisions

| Topic | Choice |
|-------|--------|
| At 0 | Speak `hold_done`; **do not** call `completeSet`; clock **counts up** (elapsed past target) |
| Layout | Big live clock (C); quiet **Log N s** +/− while running (hybrid B) |
| Stop | Freeze clock; paste **elapsed** into log seconds; Stay on work; Stop disabled |
| Log default | **Prescribed** until Stop (or manual +/−) |
| Log set / swipe | `completed` at log seconds → rest |
| Couldn't finish | If running: stop + paste elapsed; then `muscular_failure` at log seconds → rest |
| Skip | Unchanged (0, no duration) |
| Rep work | Unchanged (keeps Failed as today) |

## Behaviour

1. Enter hold work set → start live countdown at prescribed; log seconds = prescribed; paint quiet log stepper.
2. Tick: countdown; at 0 speak `hold_done` once; then continue showing **total elapsed** held (count up past prescription).
3. **+/−** on log row anytime adjusts log seconds only (does not move the live clock).
4. **Stop** → stop interval; set log seconds = elapsed held; show frozen clock = that value; Stop disabled.
5. **Log set** or swipe → `completed` at log seconds → rest.
6. **Couldn't finish** → ensure stopped + paste if needed; `muscular_failure` at log seconds → rest.
7. Leave phase / Skip / swap clears the work-hold timer without auto-complete.

### Elapsed vs log

- **Elapsed** = seconds held since start.
- **Log seconds** = value committed on Log / Failed; starts prescribed; Stop overwrites with elapsed; +/− edits log.
- Hero while running: remaining while counting down; **total elapsed** after 0 / when stopped.

## UI

- Hero: live (or frozen) seconds.
- Under hero: quiet `−` / `Log N s` / `+`.
- Actions: **Stop** (hold-only); **Log set**; **Couldn't finish**; **Skip set**.

## Modules

- `src/ui/sessionWorkHold.ts` — no auto-log; count-up; `stop()` returns elapsed
- `src/ui/sessionView.ts` — wire Stop; drop auto-`completeSet`
- `src/ui/sessionChalk.ts` — hold hero + log row + Stop
- `src/ui/sessionControls.ts` — Stop; hold Log/Failed use log seconds
- Tests + `e2e/work-hold.spec.ts` update

## Out of scope

- Warmup / cool-down station hold UX
- Rest-screen edit of the previous set
- Changing rep-set Failed behaviour

## Acceptance

- [ ] Work hold at 0: `hold_done`, stay on work, clock continues up
- [ ] Stop pastes elapsed into log; clock frozen
- [ ] Log +/− editable while running and after Stop
- [ ] Log set / swipe → completed at log seconds → rest
- [ ] Couldn't finish → muscular_failure at log seconds (stop+paste if running) → rest
- [ ] No Stop → Log uses prescribed (± edits)
- [ ] Focused Vitest (+ e2e update); PR to `dev`
