# Rest go-on only after 3/4 of the rest

Status: implemented. Issue #430.

## Goal

“You seem rested” can currently appear as soon as rest starts if the pulse is already in a rested Polar zone. Offer go-on only after three quarters of the current rest stretch has elapsed, and only in `very_light` or `light`.

## Decisions

- Gate: elapsed rest `>= 0.75 * restDuration`, where elapsed is `restDuration - secondsLeft`.
- After that point, still require Polar `very_light` or `light`.
- Still one offer per rest, including later `+30` extensions.
- Still blocked when `secondsLeft <= 10` (Get ready). For a rest whose 3/4 mark falls inside that window, Get ready wins and go-on stays quiet.
- Rest-expiry `+30` (`shouldAddRest`) is unchanged.
- A `+30` starts a new 3/4 window on the added 30 seconds. If go-on was already asked, it is not offered again.
- For a 60s rest, offer only when `secondsLeft <= 15`, and still only if `secondsLeft > 10`.
- No copy, voice asset, or Polar band-edge changes.

## Behaviour

| Situation | After |
|-----------|--------|
| 60s rest, very light from the first second | Quiet until 15s remain, then offer |
| 60s rest, 16s remain, very light | Quiet (3/4 not yet elapsed) |
| After 3/4, moderate / hard / maximum | Quiet |
| `secondsLeft <= 10` | Quiet, even if 3/4 has elapsed |
| Rest shorter than the 3/4–Get ready gap (for example 20s or 30s) | No go-on; Get ready still wins |
| `+30` after go-on was asked | No second offer |
| `+30` when go-on was never asked | New 3/4 window on those 30s; Get ready still blocks the last 10s |
| Hot expiry | Still `+30` as today |

## Modules

- `src/ui/restPulse.ts` — `RestedOfferInput` gains `restDuration`; `shouldOfferRestedGoOn` requires 3/4 elapsed.
- `src/ui/sessionRest.ts` — capture `restDuration` from `state.restLeft` when rest starts; reset it to 30 after `+30`.
- `tests/ui/restPulse.test.ts` — 3/4 gate, zone gate, Get ready, once-only.
- `tests/ui/sessionRestPulse.test.ts` — timer waits until 3/4; `+30` window and once-only.
- `tests/ui/sessionRestFloor.test.ts` — go-on accent test uses a 60s rest and waits until 3/4.

## Out of scope

- Changing Polar band edges, rest-end `+30` policy, or voice copy.
- Offering go-on on a `+30` whose 3/4 mark sits inside Get ready.
