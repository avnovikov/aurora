# Aurora development guide

Contributor notes for running, testing, and shipping Aurora · Rassvet. Product orientation for Android users lives in the [README](../README.md). The first-use walkthrough is the [First-morning tutorial](tutorial/take-your-first-morning-with-aurora.md).

## Prerequisites

- **Node.js 22** (matches CI in `.github/workflows/ci.yml`)
- **npm** (lockfile: `package-lock.json`)
- **Android Studio** for the Capacitor Android project under `android/`
- **Android SDK / build tools** to build or verify release APKs (`apksigner`)
- A physical Android device for Bluetooth heart-rate work and device snapshots

There is no shipped web product. The Vite preview is a local UI tool only.

## Quick start

### Web preview (UI only)

```bash
npm install
npm run dev -- --host
```

Open the LAN URL in a browser (or Android Chrome) for layout and interaction checks. The preview does **not** include heart-rate-strap connection. Pulse Connect on plain HTTP in a browser does nothing useful; use the Android APK for strap work.

### Android development

```bash
npm run cap:sync    # tsc + Vite build, then Capacitor sync into android/
npm run cap:open    # open the project in Android Studio
```

App id: `com.aurora.alvorada`. Minimum SDK: **23** (Android 6). Compile / target SDK: **35** (`android/variables.gradle`).

Heart-rate uses Capacitor with `@capacitor-community/bluetooth-le` in the Android app only.

## Testing and quality

```bash
npm test          # Vitest unit and domain tests
npm run smell     # ESLint + SonarJS complexity (`--max-warnings 0`)
npm run build     # TypeScript check + Vite production build
```

CI also runs `npm run test:ui` (Playwright, phone-sized Chromium with touch) on pull requests and pushes to `main`, `mvp`, `dev`, `release/**`, and `feature/**`.

Run `test`, `smell`, and `build` before opening a PR into **`dev`**. A failing smell check fails CI the same way a failing test does: the job exits non-zero and the PR should not merge until it is fixed.

**Cursor Bugbot** (when GitHub is connected and the repo is enabled in Cursor Automations) reviews PRs for bugs and maintainability using `.cursor/BUGBOT.md`. Mechanical smell stays in CI; Bugbot is judgment, not a substitute for `npm run smell`. Settings live in `.cursor/config/bugbot.yaml` on the PR **base** branch. Autofix is enabled (`existingBranch`) so Bugbot may push fix commits onto the PR branch (Cloud Agent credits). Automatic **PR Summary** issue comments are off (`prSummary.mode: disabled`).

## Architecture

| Piece | Where / what |
|-------|----------------|
| Main tab bar | `src/ui/shell.ts` — Today, Library, Progress, History, Body, Plan, Settings |
| Session | Not a tab; replaces the tab bar for warm-up → work → cool-down → rating |
| Plan / dose / progression | Pure TypeScript under `src/rules/` (and related domain modules): no DOM, no Bluetooth |
| On-device storage | Android: Keystore-backed `window.AuroraSecure` for sensitive `aurora.poc.*` keys. Browser / unit tests without the bridge: `localStorage` (plaintext, preview only) |
| Heart rate | BLE in the Capacitor Android build only |
| Voice | Prebuilt WAV packs under the voice pipeline; lines in `src/voice/` |
| Optional host | Lightsail static HTTPS for a later PWA experiment — see [deploy/lightsail.md](deploy/lightsail.md). Not required for the APK or for BLE |

The web preview and the Android WebView share the same TypeScript UI. Capacitor wraps that UI for device APIs. Release APKs are signed locally; see below.

Common storage keys: `aurora.poc.profile.v1`, `aurora.poc.planQueue.v1`, `aurora.poc.planDays.v1`, `aurora.poc.history.v1`, `aurora.poc.memory.v1` / `aurora.poc.memory.v2`, `aurora.poc.session.v1`.

## Branches and releases

- **`dev`** is the day-to-day integration branch. Feature and bug work branches from `origin/dev` and opens PRs into `dev`.
- **`mvp`** (and `release/**`) are **release** branches. Promote from `dev` when cutting a release candidate; do not land ordinary feature PRs there.
- Merge to **`main`** only as part of an explicit release (version bump, release notes, signed APK on GitHub Releases).
- Do not treat a casual merge to `main` as a release.

### Branch protection (solo maintainer)

Rulesets require a PR (no direct pushes; no delete / force-push) on `main`, `mvp`, `dev`, and `release/**`. Repo admins may bypass when needed.

| Target | Required checks before merge |
|--------|------------------------------|
| **`dev`** | `test-and-smell`, `ui` (Bugbot reviews human-authored PRs; not a merge gate — individual Bugbot plans skip Dependabot/bot PRs) |
| **`main`**, **`mvp`**, **`release/**`** | `test-and-smell`, `ui`, `SAST + Dependencies + Secrets` |

Full security (CodeQL, npm audit high+, Trivy HIGH+, Gitleaks) is a merge gate only on release lines and `main`. It still runs on push to `dev` (informational) and on a weekly schedule. Dependabot and secret scanning stay enabled at the repo level.

Release APKs are signed on a developer machine. The keystore stays out of Git and out of CI (`android/keystore.properties.example`). Confirm a downloaded APK’s certificate SHA-256 as described in the README Install details.

The README states the latest GitHub Release (**0.1.4**). `dev` and `package.json` / Android `versionName` are still **0.1.4** until the next cut; bump version numbers and the README download line when that release is published. Product changes already on `dev` are summarised under [On `dev` since 0.1.4](../README.md#on-dev-since-014).

## Device snapshots

Optional fixture for tests and docs:

```bash
node scripts/pull-device-snapshot.mjs
```

Requires USB debugging and a debuggable build. Snapshots live under `.device-snapshots/` and are **not** shipped in the APK. They hold real training data, so never use them for public screenshots.

## Help screenshots

The README and tutorial screenshots in `docs/help/screenshots/` come from a script, not from a phone:

```bash
node scripts/help-screenshots.mjs
```

It starts Vite on the first free port from 5351, opens the app in Google Chrome at phone size (390 × 844, device scale 2, `en-GB`, Europe/London), seeds `localStorage` from `scripts/fixtures/help-sample.json`, walks first-run setup (Upper body) and every tab, writes the PNGs and stops Vite. The clock is pinned to the fixture's `now`, so the weeks and "this week" stay the same on every run. Set `HELP_SHOTS_CHANNEL=chromium` to use Playwright's own Chromium instead of Chrome.

The fixture is invented sample data: eight weeks of Upper body · B and Lower body · A sessions (the oldest two weeks summary-only, the rest with set logs, the last four weeks with heart-rate averages), a generic bodyweight and heart-rate bands, and no joint history. It is deliberately push-only, so Body shows an uneven pair. Never copy values from `.device-snapshots/` or `tests/fixtures/device/` into it: the README is public. Look at each PNG before committing.

## Troubleshooting

| Symptom | What to check |
|---------|----------------|
| Device not listed | USB debugging authorised; `adb devices`; correct cable / wireless pair |
| `cap:sync` fails | Run `npm run build` alone; fix TypeScript errors first |
| No heart-rate in browser | Expected — use the Android APK |
| Vite LAN unreachable | Phone and machine on the same network; firewall; `npm run dev -- --host` |
| `npm run smell` fails | Fix ESLint / complexity findings; CI uses `--max-warnings 0` |

## Related docs

| Doc | Role |
|-----|------|
| [README](../README.md) | Product orientation, download, privacy |
| [First-morning tutorial](tutorial/take-your-first-morning-with-aurora.md) | End-user walkthrough |
| [Shell-tab reference](reference/aurora-shell-tabs.md) | Tabs, Session, storage keys |
| [Terms](TERMS.md) | Use conditions and disclaimer |
| [Privacy](PRIVACY.md) | Local-only data; GDPR and CCPA/CPRA checklist |
| [Lightsail deploy](deploy/lightsail.md) | Optional HTTPS host |
