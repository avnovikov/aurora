# Loaded-move rep bands Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give externally loaded work moves five-tier max-clean-rep bands at working weight via the #262 researched-standards pipeline (#300).

**Architecture:** Fix mis-typed catalogue rows (swings), research/update `tier-research.json` for in-scope loaded moves, rebuild `researchedStandards.ts`, extend Vitest guards. No second standards system; no load-kg UI.

**Tech Stack:** TypeScript, Vitest, `npm run standards:researched`, existing Library/planner consumers.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-11-28-loaded-move-rep-bands-design.md`
- PR to `dev`; issue #300
- Source ladder: ≥2 sources → one coaching/prescription → pattern coaching composite
- Drills (halo, pirate ships, figure-8, etc.) and plyo KB pushups stay `not_max_test`
- Re-research only BW-parent derived loaded bands; loaded→loaded chains recompute

---

### Task 1: Catalogue fixes (swings)

- [ ] Make kettlebell swings classify as `hinge` work (not mobility) in `patternByName` / wger map
- [ ] Regenerate or patch `wgerCatalogue` so `wger_331` / `wger_9` are work + reps
- [ ] Tests for pattern inference; commit

### Task 2: Research pass — pattern anchors + audit

- [ ] Write audit list under `docs/superpowers/specs/2026-11-28-loaded-move-rep-bands/`
- [ ] Fill pattern-anchor bands (swing, press, row, squat, hinge, clean, snatch, floor press, windmill, curl, weighted push-up)
- [ ] Update `tier-research.json` (+ CSV if required); rebuild; commit

### Task 3: Research pass — remaining in-scope moves

- [ ] Map each remaining id to sourced / single-source / derived-from-anchor
- [ ] Re-research BW-parent rows (Alternating KB Press, Overhead KB Squats, …)
- [ ] Rebuild; pin any new variant-order conflicts; commit

### Task 4: Tests + verify

- [ ] Extend `researchedStandards.test.ts` for in-scope / drill exclusions / no BW parents
- [ ] Focused Vitest + `standards:researched` reproducibility
- [ ] Commit; open PR to `dev` (`Closes #300`)
