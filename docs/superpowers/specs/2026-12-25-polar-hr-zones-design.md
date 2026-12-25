# Polar heart-rate zones

Status: approved for implementation. Issue #426.

## Goal

Replace Aurora’s Karvonen reserve bands with Polar’s default sport zones: five bands as a percent of max heart rate. Resting heart rate stays on the profile and is unused for zones.

## Bands

A band starts when `bpm / maxHeartRateBpm` reaches that Polar percent. A reading below 50% of max is very light. A reading above max is maximum.

| Name | Polar | Max 185 |
|---|---|---|
| `very_light` | below 60% | 110 and under |
| `light` | 60–70% | 111–129 |
| `moderate` | 70–80% | 130–147 |
| `hard` | 80–90% | 148–166 |
| `maximum` | 90% and up | 167 and up |

140 bpm at max 185 is moderate.

## Rest and warm-up

- Go-on (“You seem rested”) in `very_light` or `light`.
- Rest expiry adds 30 seconds in `moderate`, `hard`, or `maximum`.
- Warm-up wound-up high zones: `moderate`, `hard`, `maximum`.

## Out of scope

The 3/4-of-rest gate for go-on.
