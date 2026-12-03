# Work-screen PB + session pulse reading — design

**Status:** approved for implementation (2026-12-03)  
**Date:** 2026-12-03  
**Issues:** #346 (work PB), #347 (session pulse on work/rest)  
**Related:** `2026-11-15-personal-best-design.md`, `2026-11-30-rest-floor-readable-design.md` (pulse chip gated to warm-up — reversed here for work/rest when connected)

## Intent

1. **Story:** During a work set, show a quiet personal best under the dose when one already exists, so the athlete can glance at what to beat without celebrating mid-set.
2. **Bug:** When a strap is connected, show the live heart-rate reading on work and rest (not only warm-up), with existing zone colour bands. Chip text is the BPM number only.

## Decisions

| Topic | Choice |
|-------|--------|
| PB when | Only if `bestReps` exists for the current move; hide if none |
| PB where | Under the dose figure on the **work** screen (`PB 12 reps` / `PB 40s`) |
| PB feedback | Quiet label only — no mid-set chase, no “new PB” on this screen |
| Pulse surfaces | **Work + rest:** show the chip when the strap is connected. **Warm-up:** keep today’s always-on chip (including idle). |
| Pulse chrome | Existing session bar: reading left, **Strap** right — no new layout |
| Pulse copy | When BPM is known: digits only (`142`), not `Pulse 142`. When connected but no reading yet: keep existing idle chip string. Today screen copy unchanged |
| Zone colours | Unchanged — `data-hr-zone` / palette bands on the chip |

## Work PB

### Behaviour

- Source: same stored best as Library / History — `ExerciseMemory.bestReps` for the current exercise (and hold vs reps unit via `personalBestUnit` / existing formatters).
- Placement: immediately under the work dose block (reps stepper or hold seconds), above dose note / weight controls as layout allows — secondary to the dose, brass/quiet styling consistent with other PB inline treatment (`PB · n` style compact is fine; prefer `PB 12 reps` / `PB 40s` for readability under the figure).
- Surfaces: **work only**. Not on rest, cool-down, or between-set chrome beyond work.
- No empty state on work (do not show “no PB yet”).

### Out of scope

- Live “meet/beat” highlighting while adjusting dose or during a hold timer  
- “New PB” toast / flash after Log set (History already surfaces new PB)  
- Changing how `recordBestReps` works  

## Session pulse reading

### Behaviour

- Replace the warm-up-only gate in `shellHtml` / `pulseBarHtml` (`isWarmupSurface(...)`) with: show chip if warm-up surface **or** `state.pulse.connected` (so work/rest regain the reading when strapped).
- Change chip text when BPM is present from `Pulse ${bpm}` to `${bpm}` only (`pulseChipText` in `sessionPulse.ts`). Zone attribute and lost-strap coral behaviour stay as today.
- Rest continues to use zone for extend / go-on logic; this change is visibility + copy, not rest rules.

### Out of scope

- New layout for the strap row  
- Changing connect / disconnect controls  
- Showing pulse when never connected (no new empty marketing on work)  

## Testing (acceptance)

**PB**

- Work with memory best → markup includes quiet PB under dose with correct unit  
- Work with no best → no PB string  
- Rest / warm-up → no work PB label  

**Pulse**

- Connected with BPM on work and on rest → footer shows numeric chip + Strap; zone attribute when in band  
- Not connected on work/rest → no chip; Strap remains  
- Chip text is digits only (no `Pulse ` prefix) when BPM set  
- Warm-up still shows the chip (including idle)  
- Existing pulse-lost / status behaviour unchanged  

## Implementation notes

- Likely touch: `sessionChalk.ts` (gate + work hero/dose), `sessionPulse.ts` (`pulseChipText`), CSS if needed for under-dose PB, Vitest updates (`sessionRestFloor.test.ts` “pulse line only during the warm-up”, `sessionPulse.test.ts`, `sessionScreen.test.ts`, station swipe tests expecting `Pulse 72`).
- Prefer reusing `formatPersonalBestValue` / unit helpers from `src/library/personalBest.ts` rather than inventing a third formatter.
