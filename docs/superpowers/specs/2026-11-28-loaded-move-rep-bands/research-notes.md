# Research notes — loaded-move rep bands (#300)

Working-weight assumption (every method note): challenging but repeatable working bell (~8–15RM for grind lifts; a power bell for ballistics).

## Pattern anchors (first pass)

| Family | Band (N/B/I/A/E) | Sources | Mapping |
|---|---|---|---|
| Two-hand swing | 5/10/20/30/50 | [kettlebellsworkouts.com](https://kettlebellsworkouts.com/kettlebell-exercises-how-many-reps/) (beg 5–10, general 10–20); [HelloMyTrainer](https://hellomytrainer.com/exercises/kettlebell-swings) (3×10 / 5×15 / 10×15); Sport Science Insider endurance 20–30+ | Single-set max clean at power bell; novice = round(0.67×10) |
| One-arm swing | 4/8/17/25/42 | Two-hand ÷ 1.2 (harder unilateral) | derived |
| Strict press | 2/5/8/12/15 | StrongFirst volume ladders to 5, working ~5RM ([STRONG!](https://www.strongfirst.com/brutally-strong-with-double-kettlebells/), ROP ladders); SFG beginner press entry after solid 5s | Grind lift at ~5–8RM working bell |
| Push press / jerk | 3/5/10/15/20 | Strict × ~1.2 with leg drive (coaching composite) | derived from strict |
| Row (1-arm) | 5/8/12/20/30 | BarBend / Liftsmith 8–12 hypertrophy; seto 15–20 endurance; kbemom 10–12 | Max clean at working bell |
| Loaded squat (goblet/front) | 5/8/12/20/30 | NASM ~10–15; getfitcraft 8–12; StrengthLevel popular 3×10 (prescription only, not 1RM kg) | Grind |
| Hinge / deadlift | 5/8/12/20/30 | Same grind composite as squat/row | coaching composite |
| Clean | 3/5/8/12/18 | Ballistic skill; shorter sets than swing | coaching composite |
| Snatch | 2/4/8/12/16 | Harder than clean; SFG timed tests not used as strip | coaching composite |
| Floor press | 5/8/12/18/25 | Unilateral loaded press accessory | coaching composite |
| Windmill (strength) | 2/4/6/10/15 | Technique-limited loaded side bend | coaching composite |
| Curl / isolation | 5/8/12/20/30 | Standard isolation working sets | coaching composite |
| Weighted push-up | 3/5/10/15/20 | Harder than BW push-up family; working load | coaching composite |
| Get-up | keep existing TGU bands unless BW-parent rule hits | — | — |

## Audit counts (design-time)

See `audit.json`: add_band 47, re_research_bw_parent 3, fix_generic_hold 2, exclude_drill 10, keep 12.

## Progress (2026-11-28)

- Catalogue: kettlebell swings → hinge work; hang cleans → dynamic reps; sumo high pull → hinge work.
- Band families: exclude kettlebell/dumbbell/weighted/renegade/goblet from push-up/lunge/row/crunch families so loaded bands stick.
- First + second research batches applied; `not_max_test` 126 → 83.
- Loaded work moves with bands: **63 / 64** (drills stay tierless: 10/10).
- **`wger_2661` Dumbbell Calf Raise:** catalogue row carries Endura BW calf raise band 17/25/60/100/150 (same as `calf_raise`); no enrich exception.
- **Conditioning bands:**
  - **Podstawski et al. 2019** ([PMC6815084](https://ncbi.nlm.nih.gov/pmc/articles/PMC6815084/)) 3-MBT men 18–25 Table 3 floors **28/38/47/66/76** → sourced on `ntc_squat_thrust` (no push-up protocol). `hf_139` / `hf_140` derived ÷1.2.
  - **Web coaching (continuous seconds/reps)** for cadence work:
    - Jumping jacks **20/30/45/60/90** s (Daily Burn / HelloMyTrainer / Revns).
    - High knees **15/30/45/60/90** s; squat/plank jacks shorter; crawls timed.
  - **Plyo web coaching audit (2026-11-28):**
    - **Banded (cadence/bounce):** star jump **20/30/45/60/90** reps (Fitbod + jack cousin); ski hops **10/20/30/45/60** s (BestExercise continuous skater 20–30 s); butt kicks / skipping / skating / carioca from Fitnesskar, BeginnerFitPath, Vertical Jump Lab.
    - **Stay `not_max_test` (coaching agrees):** depth jump (PoinT GO / NASM — height/RSI, 3–5×4–6, never to failure); standing/side long jump (distance cm); bench/box jump (height + low power volume); knee tuck jump (technique screen / power sets); rocket jump; single-leg lateral hop & diagonal bound (distance/control); snap-down & soft-landing holds (landing quality drills).
