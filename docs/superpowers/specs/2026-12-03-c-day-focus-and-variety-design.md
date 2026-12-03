# C-day focus and resolved variety

[Issue #353](https://github.com/avnovikov/aurora/issues/353)

A is the working day and B is the easier day. C keeps the same movement recipe, but gives its first slot to an explicit goal or to a gap in recent training. A template's default targets still inform its warm-up; they are not user-selected goals.

Without an explicit goal, C ranks usable ladders by no logged work in the last 14 days, then lower demonstrated tier, then fewer recent work sets. Recipe order breaks ties. Set-level history counts actual completed work; legacy summaries approximate sets from their exercise list. The configured Plan Level remains a selection and dosing default, not evidence of strength.

C avoids repeats with its A/B siblings after session rules run. If a C move resolves to the same exercise as a sibling, try a suitable alternative on the same ladder at the same difficulty or one tier easier. Re-resolve the alternative before accepting it. Keep the original when no alternative fits or the repeat serves the explicit goal. Plan preview and Today use the same rolling forecast and the most recent completed work for each A/B letter in that block. New history rows retain the block ID and letter after the template is pruned; older history with no surviving template cannot reliably identify the block.

Rebuilding replaces queued letters in place while preserving day and block IDs, order, non-block days, explicit goals and saved swaps. New work slots record their original exercise so rebuild can distinguish a saved swap from an untouched pick. The snapshot tool lists legacy slots that lack that provenance and keeps them unless the operator passes `--reset-legacy-slots`. It produces a reviewable storage patch locally and does not change the device.
