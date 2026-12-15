# Pulse shout: once per set + adaptive gap (mean + 1σ)

## Goal

Cut false “pulse not reading” shouts. Keep coral UI as today. Learn typical recovered silence gaps on-device and shout only when silence is unusually long — and **at most once per work set**.

## Decisions

| Topic | Choice |
|-------|--------|
| Shout cap | **Once per work set** (not per exercise, not per session) |
| Learning sample | Every silence gap that **recovers with a valid BPM** (including gaps that already shouted) |
| Persistence | On device across sessions (`aurora.poc.pulseGap.v1`) |
| Shout floor | Never below **15s** (`PULSE_LOST_SHOUT_MS`) |
| Coral | Unchanged: **5s** silence (`PULSE_LOST_UI_MS`) |
| Old repeat | Drop “shout every 15s while still silent” within a set |

## Behaviour

### Silence

Unchanged: connected + `lastValidAtMs`; silence age = `now - lastValidAtMs`. Valid BPM refreshes `lastValidAtMs`.

### Coral

`shouldShowPulseLost` / `.pulse-lost` when silence ≥ 5s. No once-per-set latch.

### Recording a gap

When a valid BPM arrives after a period with `lastValidAtMs` set:

1. `gapMs = now - previousLastValidAtMs`
2. If `gapMs` is positive and the strap was still treated as connected for that interval, update Welford stats: `n`, `meanMs`, `m2`
3. Ignore tiny gaps below a noise floor (e.g. **&lt; 500ms**) so parse jitter does not dominate

### Shout threshold

```
σ = sqrt(m2 / (n - 1))                               // n ≥ 2
thresholdMs = max(15_000, meanMs + σ)                // when n ≥ MIN_GAPS
thresholdMs = 15_000                                 // when n < MIN_GAPS
```

`MIN_GAPS = 5`. Use **sample** standard deviation.

### When to shout

On the pulse watch tick (≈2s):

1. Coral paint as today
2. Shout only if:
   - silence ≥ `thresholdMs`, and
   - this **work set** has not shouted yet (`shoutedThisSet === false`), and
   - connected with a last-valid timestamp

On shout: speak `pulse_not_readable` (louder); set `shoutedThisSet = true`; update `lastShoutAtMs` for diagnostics (no longer drives a 15s repeat).

### Resetting the once-per-set latch

Clear `shoutedThisSet` when a **new work set** begins (set index advances, or work item changes, or hold/rep set is logged and the next set starts). Warm-up / cool-down / rest: latch **once until a valid BPM returns** (clear `shoutedThisSet` / segment flag on BPM recovery) so non-work phases do not spam either — without inventing a “set” there.

### BLE disconnect

Unchanged: status “Pulse strap disconnected.”; silence path does not apply when `connected === false`. Out of scope: disconnect grace.

## Persistence

```ts
// aurora.poc.pulseGap.v1
{ version: 1, n: number, meanMs: number, m2: number }
```

Load at session start (or first pulse connect). Save after each accepted gap update (debounced ok). Use the same secure/storage path as other `aurora.poc.*` keys.

## Modules

- `src/voice/pulseAlert.ts` — threshold helpers; once-per-set check inputs; drop repeat-interval gate for shout
- `src/pulse/pulseGapStats.ts` (new) — Welford update, σ, threshold, load/save
- `src/ui/pulseState.ts` / `sessionTypes` — `shoutedThisSet` (or equivalent) on watch state
- `src/ui/sessionView.ts` — record gap on BPM; reset latch on new set; wire threshold
- Tests: `tests/voice/pulseAlert.test.ts`, new `tests/pulse/pulseGapStats.test.ts`

## Test contract

- n &lt; 5 → threshold 15s
- mean 8s, σ 2s → threshold still 15s (floor)
- mean 20s, σ 5s → threshold 25s
- two shout-eligible ticks in same set → only first shouts
- new set → can shout again
- recovered gap updates n/mean; gap after shout still counts
- coral still true at 5s silence

## Out of scope

- Changing coral timing or copy
- BLE reconnect grace / auto-reconnect
- Changing spoken `pulse_not_readable` lines
- Adaptive coral
