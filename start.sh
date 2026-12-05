#!/bin/bash
# Starts the whole Adsonly stack for local testing: Docker services, the Rust API and the web app.
#   ./start.sh          everything (Ctrl+C stops the API and the web app; Docker services keep running)
#   ./start.sh stop     also stops the Docker services
#
# Web app:   http://localhost:5190
# API:       http://localhost:8090
# Sign-in:   http://localhost:8180   Mail: http://localhost:8025
set -euo pipefail
cd "$(dirname "$0")"

if [ "${1:-}" = "stop" ]; then
  scripts/dev.sh down
  exit 0
fi

if ! docker info >/dev/null 2>&1; then
  echo "Docker is not running. Start Docker Desktop and run this again." >&2
  exit 1
fi

# Something already on a port means a copy is running: say so instead of failing halfway.
for port in 8090 5190; do
  if lsof -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
    echo "Port $port is already in use. Stop the program using it (lsof -iTCP:$port -sTCP:LISTEN) and run this again." >&2
    exit 1
  fi
done

[ -d app/node_modules ] || (cd app && npm install)

pids=()
cleanup() {
  echo
  echo "Stopping the API and the web app..."
  for p in "${pids[@]}"; do kill "$p" 2>/dev/null || true; done
  # dev.sh runs cargo under it; make sure the API is gone too
  pkill -f target/debug/adsonly-backend 2>/dev/null || true
}
trap cleanup EXIT INT TERM

# Docker services, then the API (dev.sh waits for Keycloak before it starts the API)
bash scripts/dev.sh &
pids+=($!)

# Wait until the API answers, so the web app does not start against nothing
echo "Starting the backend (the first run compiles the API and can take a few minutes)..."
until curl -sf http://localhost:8090/ready >/dev/null 2>&1; do
  if ! kill -0 "${pids[0]}" 2>/dev/null; then echo "The backend stopped. Scroll up for the reason." >&2; exit 1; fi
  sleep 3
done
echo "API ready."

(cd app && npm run dev) &
pids+=($!)

echo
echo "  Web app   http://localhost:5190"
echo "  Sign in   tester@adsonly.test / Adsonly-Test-1  (local test user)"
echo
wait
