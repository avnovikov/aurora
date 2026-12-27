# Pain swaps that spare the sore joint

Issue: #446.

## Problem

At check-in the athlete can mark a joint as sore. Aurora then swaps moves that load it. But 347 of the 437 plannable moves had no joint data, and "no data" was read as "loads nothing". A swap could give a move that loads the very joint that hurts.

## Rules

1. **Unknown is never safe.** While a joint is sore, Aurora does not choose a move without joint data.
2. **A swap must suit.** It has the same movement pattern, mainly trains a muscle the original trains, spares the sore joint, is not elite, is not harder, and is not already in today's session. The closest one wins: same ladder first, then nearest level.
3. **Otherwise the move is left out.** The session names it and the joint, on the first warm-up station and on the done screen. If nothing is left, the warm-up leads straight to the cool-down.
4. **Moving up and stepping back obey the same rule**, and so do Swap, Easier and Never again during the workout.
5. **The dose belongs to the new move.** It comes from the Library's standards, with any light-day or deload cut. It is not copied from the old move.
6. A hand-picked move without joint data stays, with a note that its load is not known.

An elite move that spares the sore joint stays in the plan. Elite moves are only barred as replacements.

## Joint data

`src/data/jointLoads.ts` lists the joints for every plannable move that lacked them, and adds joints missing from some that had them. Each group says what it rests on:

- **Measured:** a study measured load at a joint in this or a very close move. Sources: [handstand](https://pmc.ncbi.nlm.nih.gov/articles/PMC12745452/), [press to handstand](https://doaj.org/article/d0c4132531b64ce2b845a9a8d84b06ee), [dips](https://pmc.ncbi.nlm.nih.gov/articles/PMC9603242/), [rings strength skills](https://pmc.ncbi.nlm.nih.gov/articles/PMC10059656/), [single-leg squats](https://pmc.ncbi.nlm.nih.gov/articles/PMC6903410/), [pull-ups](https://pmc.ncbi.nlm.nih.gov/articles/PMC4916995/), [push-ups](https://pubmed.ncbi.nlm.nih.gov/16540847/).
- **Mechanics:** worked out from which joints hold or move the body in the exercise as the Library describes it.

Most groups rest on mechanics. That includes planches, levers, the human flag and the dragon flag: no study measuring all their joints was found. When in doubt the joint is listed, because a missed swap costs less than a sore joint. The data says which joints work, not how hard, and it is not medical advice.

The neck is recorded where it matters, but it cannot be marked at check-in.

## Not covered

- The warm-up and cool-down are not checked against a sore joint.
- The 273 moves Aurora never plans still have no joint data. They are not offered while a joint is sore.

## Tests

- Every plannable move has joints; every listed id exists once; every measured group has a source.
- Every joint, on every built-in day and every kind of generated block, for a new, an advancing and a stalled athlete: nothing in the session loads the joint, no replacement is elite, and every slot is either trained or reported.
- Swap, Easier and Never again spare the joint.
- A session with nothing left still ends properly.
- The planner audit changes only in the pain scenarios.
