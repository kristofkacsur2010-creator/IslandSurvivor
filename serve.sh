#!/bin/sh
# Serve the development build (separate JS modules) over http://localhost:3000
cd "$(dirname "$0")" || exit 1
PORT="${PORT:-3000}"
if command -v python3 >/dev/null 2>&1; then
  echo "Island Survivor dev build: http://localhost:$PORT  (Ctrl+C to stop)"
  exec python3 -m http.server "$PORT"
fi
if command -v bun >/dev/null 2>&1; then
  echo "Island Survivor dev build: http://localhost:$PORT  (Ctrl+C to stop)"
  exec bun server.js
fi
echo "Need python3 or bun to serve the dev build." >&2
echo "You can still play offline by opening island-survivor.html directly." >&2
exit 1
