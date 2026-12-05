#!/bin/bash
# Starts the supporting services in Docker and runs the Rust API on the host (fast rebuilds).
#   scripts/dev.sh          infra + API
#   scripts/dev.sh infra    infra only
#   scripts/dev.sh down     stop everything
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] && { set -a; . ./.env; set +a; }

KC_PORT="${KEYCLOAK_PORT:-8180}"
MODE="${1:-all}"
if [ "$MODE" = "down" ]; then docker compose down; exit 0; fi
. scripts/check-prereqs.sh

# The "What brings you to Adsonly?" required action is a small Keycloak extension; build it when the jar is missing or older than its source.
JAR=keycloak/providers/adsonly-keycloak.jar
if [ ! -f "$JAR" ] || [ -n "$(find keycloak/extension/src keycloak/extension/pom.xml -newer "$JAR" -type f 2>/dev/null | head -1)" ]; then
  echo "Building the Keycloak extension..."
  if command -v mvn >/dev/null 2>&1; then
    (cd keycloak/extension && mvn -q -B package)
  else
    docker run --rm -v "$PWD/keycloak/extension":/w -w /w maven:3.9-eclipse-temurin-21 mvn -q -B package
  fi
  mkdir -p keycloak/providers && cp keycloak/extension/target/adsonly-keycloak.jar "$JAR"
fi

docker compose up -d postgres redis meilisearch rustfs mailpit keycloak

echo "Waiting for Keycloak..."
until curl -sf "http://localhost:${KC_PORT}/realms/adsonly/.well-known/openid-configuration" >/dev/null 2>&1; do sleep 3; done

# Local development only: let the admin console work over plain http. Never do this behind a real domain.
if [ "${ENV:-development}" != "production" ]; then
  docker compose exec -T keycloak /opt/keycloak/bin/kcadm.sh config credentials --server http://localhost:8080 --realm master \
    --user "${KEYCLOAK_ADMIN:-admin}" --password "${KEYCLOAK_ADMIN_PASSWORD:-change-me-keycloak}" >/dev/null
  docker compose exec -T keycloak /opt/keycloak/bin/kcadm.sh update realms/master -s sslRequired=none >/dev/null
fi
# Theme, the onboarding required action, token claims and (when GOOGLE_CLIENT_ID is set) Google sign-in. Safe to repeat.
KEYCLOAK_URL="http://localhost:${KC_PORT}" python3 keycloak/configure.py || echo "Warning: keycloak/configure.py failed; sign-in may look or behave differently."
echo "Keycloak ready: http://localhost:${KC_PORT}  (admin console: user ${KEYCLOAK_ADMIN:-admin})"
echo "Mail (verification emails): http://localhost:${MAILPIT_UI_PORT:-8025}   Storage console: http://localhost:${RUSTFS_CONSOLE_PORT:-9201}"
[ "$MODE" = "infra" ] && exit 0

cd backend
export ENV="${ENV:-development}" PORT="${API_PORT:-8090}"
export DATABASE_URL="${DATABASE_URL:-postgres://adsonly:${POSTGRES_PASSWORD:-adsonly_secret}@localhost:${POSTGRES_PORT:-5440}/adsonly}"
export REDIS_URL="${REDIS_URL:-redis://localhost:${REDIS_PORT:-6390}}"
export KEYCLOAK_URL="http://localhost:${KC_PORT}" KEYCLOAK_REALM=adsonly KEYCLOAK_SERVICE_SECRET="${KEYCLOAK_SERVICE_SECRET:-dev-service-secret-change-me}"
export KEYCLOAK_CLIENTS="${KEYCLOAK_CLIENTS:-adsonly-web,adsonly-mobile,adsonly-test}"
export RUSTFS_ENDPOINT="http://localhost:${RUSTFS_PORT:-9200}" RUSTFS_ACCESS_KEY="${RUSTFS_ACCESS_KEY:-adsonly_rustfs}" RUSTFS_SECRET_KEY="${RUSTFS_SECRET_KEY:-adsonly_rustfs_secret}"
export MEILI_HOST="http://localhost:${MEILI_PORT:-7710}" MEILI_MASTER_KEY="${MEILI_MASTER_KEY:-adsonly_meili_master_key}"
export REQUIRE_PHONE_VERIFIED="${REQUIRE_PHONE_VERIFIED:-true}"
export RUST_LOG="${RUST_LOG:-info,sqlx=warn}"
exec cargo run
