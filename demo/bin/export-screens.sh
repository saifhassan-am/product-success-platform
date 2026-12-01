#!/usr/bin/env bash
# Refresh everything the hand-built screens read, from the demo database.
#   bash demo/bin/export-screens.sh
# 1. public/screens/assets/data/   the frozen published JSON (bin/export-static.php)
# 2. public/screens/assets/        copies of the console's static-api.js and glossary.js
# 3. public/screens/_reference/    the console running in a browser only, on the same data
#                                  (it reads ../assets/data/, so there's one copy), so each
#                                  screen can be compared with it
# Re-bake the screens afterwards: node demo/bin/bake-screens.mjs
#   --reference-only   rebuild _reference/ from the console without touching the frozen data,
#                      after a console change (no re-bake needed)
set -euo pipefail

DEMO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONSOLE="$DEMO/public/console"
SCREENS="$DEMO/public/screens"
REF="$SCREENS/_reference"

cd "$DEMO"

if [ "${1:-}" != "--reference-only" ]; then
  rm -rf "$SCREENS/assets/data"
  php bin/export-static.php "$SCREENS/assets/data"
  cp "$CONSOLE/static-api.js" "$SCREENS/assets/static-api.js"
  cp "$CONSOLE/glossary.js" "$SCREENS/assets/glossary.js"
fi

rm -rf "$REF"
mkdir -p "$REF"
# The shell, with the browser-only API loaded before core.js. It is the screens' own copy, so it
# reads the same frozen data in ../assets/data/.
sed 's#<script src="core.js"></script>#<script src="../assets/static-api.js"></script>\n  <script src="core.js"></script>#' \
  "$CONSOLE/index.html" > "$REF/index.html"
cp "$CONSOLE/app.css" "$CONSOLE/core.js" "$CONSOLE/glossary.js" "$REF/"
cp -R "$CONSOLE/pages" "$REF/pages"

echo "Exported data, copied shared files and built _reference/ in $SCREENS"
