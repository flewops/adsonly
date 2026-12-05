#!/bin/bash
# Checks the tools the local stack needs and says what to install, before anything is started.
# Sourced by start.sh and scripts/dev.sh.
[ -f "$HOME/.cargo/env" ] && . "$HOME/.cargo/env"   # rustup puts cargo here; a non-login shell does not see it

missing=()
need() { command -v "$1" >/dev/null 2>&1 || missing+=("$2"); }

need docker  "Docker Desktop (https://docs.docker.com/get-docker/), then start it"
need cargo   "Rust (run: curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh), then open a new terminal"
need node    "Node.js 20 or newer (https://nodejs.org)"
need npm     "npm (comes with Node.js)"
need python3 "Python 3 (https://www.python.org/downloads/)"
# the Keycloak extension is built with Maven, or with Docker when Maven is not installed
if ! command -v mvn >/dev/null 2>&1 && ! command -v docker >/dev/null 2>&1; then missing+=("Maven (https://maven.apache.org) or Docker, to build the Keycloak extension"); fi

if [ ${#missing[@]} -gt 0 ]; then
  echo "Adsonly needs a few tools that are not installed yet:" >&2
  for m in "${missing[@]}"; do echo "  - $m" >&2; done
  echo "Install them and run this again." >&2
  exit 1
fi

if command -v node >/dev/null 2>&1 && [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  echo "Node.js $(node -v) is too old. Install Node.js 20 or newer." >&2
  exit 1
fi
if ! docker info >/dev/null 2>&1; then
  echo "Docker is installed but not running. Start Docker Desktop and run this again." >&2
  exit 1
fi
