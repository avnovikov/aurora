# Local CodeQL

CI runs CodeQL on every push (`.github/workflows/security.yml`). You can run the same JavaScript/TypeScript queries locally before you push.

## One-time setup

1. Install the recommended extensions. VS Code and Cursor prompt for them from `.vscode/extensions.json`:
   - **GitHub CodeQL** (`github.vscode-codeql`): databases, queries, results.
   - **SARIF Viewer** (`ms-sarifvscode.sarif-viewer`): browses `results.sarif`.
2. You need a CodeQL CLI. The script uses the first one it finds:
   - `$CODEQL`, if set
   - `codeql` on `PATH` (`brew install --cask codeql`)
   - the CLI the CodeQL extension downloads. It downloads one the first time you run any CodeQL command in the editor.

## Commands

| Command | What it does | Time |
|---|---|---|
| `npm run codeql:db` | Rebuilds the database at `.codeql/aurora-js`. Uses the `paths-ignore` list from `.github/codeql/codeql-config.yml`. | ~20 s |
| `npm run codeql:scan` | Runs `security-and-quality` + `AlertSuppression` (the same queries as CI) and writes `.codeql/results.sarif`. It builds the database first if there isn't one. | ~40 s |

`.codeql/` is gitignored. Rebuild the database after code changes. The scan doesn't rebuild an existing database.

## Working in the editor

- **See the scan results:** open `.codeql/results.sarif`. SARIF Viewer lists each alert and jumps to its line.
- **Run queries yourself:** open the CodeQL view, then **Databases → Add database from folder**, and choose `.codeql/aurora-js`. Right-click a `.ql` file and choose **CodeQL: Run Query on Selected Database**, or use **CodeQL: Quick Query** for a scratch query.
- **Compare with CI:** in the CodeQL view, choose **Download database from GitHub** and pick `avnovikov/aurora`. That gets the database CI built, Java included.

## Limits

- Local scans cover JavaScript/TypeScript only. Java/Kotlin in `android/` needs a traced Gradle build, so it stays in CI.
- The CLI can't read the config's `uses: security-and-quality` line, so the script names the suites itself. If you change the query suites in `codeql-config.yml`, update `scripts/codeql-local.sh` to match.
