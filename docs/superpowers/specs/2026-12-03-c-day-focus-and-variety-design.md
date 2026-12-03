# C-day focus and resolved variety

[Issue #353](https://github.com/avnovikov/aurora/issues/353)

A is the working day and B is the easier day. C keeps the same movement recipe, but gives its first slot to an explicit goal or to a gap in recent training. A template's default targets still inform its warm-up; they are not user-selected goals.

Without an explicit goal, C ranks usable ladders by no logged work in the last 14 days, then lower demonstrated tier, then fewer recent work sets. Recipe order breaks ties. Set-level history counts actual completed work; legacy summaries approximate sets from their exercise list. The configured Plan Level remains a selection and dosing default, not evidence of strength.

C avoids repeats with its A/B siblings after session rules run. If a C move resolves to the same exercise as a sibling, try a suitable alternative on the same ladder at the same difficulty or one tier easier. Re-resolve the alternative before accepting it. Keep the original when no alternative fits or the repeat serves the explicit goal. Plan preview and Today run the same policy.

Rebuilding replaces queued letters in place while preserving day and block IDs, order, non-block days and explicit goals. The snapshot tool produces a reviewable storage patch locally; it does not change the device. A missed or unsafe rebuild should not overwrite the running session.
