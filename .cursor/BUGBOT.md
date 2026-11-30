# Aurora · Bugbot review rules

You review pull requests for **bugs, regressions, and maintainability**. Do **not** re-run or restate ESLint/SonarJS findings — CI already gates those via `npm run smell` (`test-and-smell`). Focus on judgment smells CI cannot see.

## Clean-code (review focus)

- Prefer small, single-purpose functions; flag nested conditionals and mixed concerns in one unit.
- Names should reveal intent; call out opaque abbreviations and misleading identifiers.
- Keep error handling explicit; flag swallowed exceptions, empty catches, and silent `undefined` paths.
- Prefer clear control flow over clever one-liners.
- Domain/rules code under `src/rules/` (and related pure modules) must stay free of DOM, Capacitor, and Bluetooth.
- UI/session wiring belongs in `src/ui/` / shell; do not push presentation into rules.

## PR risk axes

Flag when the diff:

1. Changes plan / dose / progression / session state without focused Vitest coverage.
2. Touches on-device storage keys (`aurora.poc.*`) or Keystore/`AuroraSecure` without a migration or clear backward-compat story.
3. Adds network, analytics, telemetry, or any off-device sync of training/health/profile data (local-first violation).
4. Widens Capacitor/Android BLE surface area without documenting device-only behavior.
5. Leaves dead code, duplicated logic, or unexplained magic numbers in hot paths.

## Comment style

- One finding per comment; cite the file/hunk.
- Prefer concrete fixes over style lectures.
- Skip nitpicks already covered by ESLint complexity limits (cyclomatic ≤10, cognitive ≤15).
- If nothing material: say so briefly; do not invent filler.
