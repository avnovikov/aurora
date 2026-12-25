#!/usr/bin/env bash
# Local CodeQL for Aurora (JavaScript/TypeScript only). See docs/codeql-local.md.
#
#   scripts/codeql-local.sh db     # (re)build .codeql/aurora-js
#   scripts/codeql-local.sh scan   # build if missing, then analyze to .codeql/results.sarif
#
# Uses the same config as CI (.github/codeql/codeql-config.yml). Java/Kotlin
# (android/) stays CI-only: it needs a traced Gradle build.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/.codeql"
DB="$OUT/aurora-js"
SARIF="$OUT/results.sarif"
CONFIG="$ROOT/.github/codeql/codeql-config.yml"

find_codeql() {
  if [ -n "${CODEQL:-}" ]; then echo "$CODEQL"; return; fi
  if command -v codeql >/dev/null 2>&1; then command -v codeql; return; fi
  # CLI downloaded by the GitHub CodeQL extension (VS Code, Insiders, Cursor).
  local base candidate
  for base in \
    "$HOME/Library/Application Support/Cursor/User/globalStorage" \
    "$HOME/Library/Application Support/Code/User/globalStorage" \
    "$HOME/Library/Application Support/Code - Insiders/User/globalStorage" \
    "$HOME/.config/Cursor/User/globalStorage" \
    "$HOME/.config/Code/User/globalStorage"; do
    for candidate in "$base"/github.vscode-codeql/distribution*/codeql/codeql; do
      if [ -x "$candidate" ]; then echo "$candidate"; return; fi
    done
  done
  echo "CodeQL CLI not found. Install the GitHub CodeQL extension and run any" >&2
  echo "CodeQL command once, or 'brew install --cask codeql', or set CODEQL=/path/to/codeql." >&2
  exit 1
}

CODEQL_BIN="$(find_codeql)"
echo "Using $("$CODEQL_BIN" version --format=terse) at $CODEQL_BIN"
mkdir -p "$OUT"

build_db() {
  # The CLI cannot resolve the action-style `uses: security-and-quality` suite
  # name, so extraction only gets the paths-ignore block of the CI config.
  local extract_config="$OUT/extract-config.yml"
  sed -n '/^paths-ignore:/,$p' "$CONFIG" > "$extract_config"
  "$CODEQL_BIN" database create "$DB" \
    --language=javascript-typescript \
    --build-mode=none \
    --source-root="$ROOT" \
    --codescanning-config="$extract_config" \
    --overwrite
}

case "${1:-}" in
  db)
    build_db
    ;;
  scan)
    [ -d "$DB" ] || build_db
    # Same queries as CI: security-and-quality plus AlertSuppression, so
    # in-source lgtm/codeql suppression comments apply.
    "$CODEQL_BIN" database analyze "$DB" \
      codeql/javascript-queries:codeql-suites/javascript-security-and-quality.qls \
      codeql/javascript-queries:AlertSuppression.ql \
      --download \
      --format=sarif-latest \
      --output="$SARIF" \
      --sarif-category=javascript-typescript
    echo "SARIF written to $SARIF"
    # Summary: results without an in-source codeql[...] suppression.
    node -e '
      const runs = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).runs;
      const open = runs.flatMap((r) => r.results).filter((r) => !(r.suppressions || []).length);
      for (const r of open) {
        const l = r.locations[0].physicalLocation;
        console.log(`  ${r.ruleId}  ${l.artifactLocation.uri}:${l.region.startLine}`);
      }
      console.log(`${open.length} unsuppressed result(s)`);
    ' "$SARIF"
    ;;
  *)
    echo "usage: $0 db|scan" >&2
    exit 2
    ;;
esac
