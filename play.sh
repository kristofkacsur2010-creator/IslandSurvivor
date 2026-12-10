#!/bin/sh
# Launch the single-file game in your browser. No install, no server, no internet.
cd "$(dirname "$0")" || exit 1
FILE="$PWD/island-survivor.html"
if [ ! -f "$FILE" ]; then
  echo "island-survivor.html is missing next to this script." >&2
  exit 1
fi
if command -v xdg-open >/dev/null 2>&1 && xdg-open "$FILE" >/dev/null 2>&1; then
  echo "Opening $FILE"
  exit 0
fi
for opener in chromium chromium-browser google-chrome firefox; do
  if command -v "$opener" >/dev/null 2>&1; then
    echo "Opening $FILE with $opener"
    exec "$opener" "$FILE"
  fi
done
echo "Could not start a browser automatically."
echo "Open this file yourself (double-click it or drag it into a browser):"
echo "  $FILE"
exit 0
