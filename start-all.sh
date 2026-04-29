#!/usr/bin/env bash
# One command: Postgres from docker-compose.yml + local backend + local Vite frontend.
# Redis is NOT in compose (see docker-compose.yml). Set REDIS_URL in .env or ensure
# Redis is already on localhost (default redis://127.0.0.1:6379).
#
# Layout: keep docker-compose.yml and package.json in the project root next to this script.
#
# Usage:
#   ./start-all.sh
#   ./start-all.sh --no-install
#   ./start-all.sh --no-docker

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ -f "${SCRIPT_DIR}/docker-compose.yml" ]]; then
  ROOT="$SCRIPT_DIR"
else
  echo "docker-compose.yml must sit in the same directory as start-all.sh (project root)." >&2
  echo "Expected: ${SCRIPT_DIR}/docker-compose.yml" >&2
  exit 1
fi
cd "$ROOT"

# Load Node from common version managers / Homebrew prefixes if not on PATH (IDE terminals often miss this).
if ! command -v node &>/dev/null || ! command -v npm &>/dev/null; then
  if [[ -s "${HOME}/.nvm/nvm.sh" ]]; then
    # shellcheck source=/dev/null
    . "${HOME}/.nvm/nvm.sh"
  fi
fi
if ! command -v node &>/dev/null || ! command -v npm &>/dev/null; then
  if command -v fnm &>/dev/null; then
    eval "$(fnm env --shell bash 2>/dev/null || fnm env)"
  fi
fi
if ! command -v node &>/dev/null || ! command -v npm &>/dev/null; then
  for _prefix in /opt/homebrew/opt/node/bin /usr/local/opt/node/bin; do
    if [[ -x "${_prefix}/npm" ]]; then
      export PATH="${_prefix}:${PATH}"
      break
    fi
  done
fi

NO_INSTALL=false
NO_DOCKER=false
for arg in "$@"; do
  case "$arg" in
    --no-install) NO_INSTALL=true ;;
    --no-docker) NO_DOCKER=true ;;
    -h|--help)
      echo "Usage: $0 [--no-install] [--no-docker]"
      echo "  --no-docker   Do not run docker compose; expect Postgres at DATABASE_URL (from .env or default)."
      exit 0
      ;;
  esac
done

# Prefer Docker Desktop's CLI (includes Compose v2) if the app is installed but PATH points elsewhere.
DOCKER_DESKTOP_RES="/Applications/Docker.app/Contents/Resources/bin"
if [[ -d "${DOCKER_DESKTOP_RES}" ]]; then
  export PATH="${DOCKER_DESKTOP_RES}:${PATH}"
fi

# Wait for Docker Desktop / engine so the user doesn't have to start the app manually every time.
ensure_docker_engine() {
  if docker info &>/dev/null; then
    return 0
  fi

  if [[ "$(uname -s)" == "Darwin" ]] && [[ -d "/Applications/Docker.app" ]]; then
    echo "==> Docker engine not reachable — opening Docker Desktop…" >&2
    echo "    (First launch can take 1–2 minutes; accept any permission prompts.)" >&2
    open -a Docker 2>/dev/null || true
    local i
    for i in $(seq 1 90); do
      if docker info &>/dev/null; then
        echo "==> Docker engine is ready." >&2
        return 0
      fi
      if (( i % 15 == 0 )); then
        echo "    …still waiting (${i}/90) — ensure Docker Desktop finished starting" >&2
      fi
      sleep 2
    done
  else
    local j
    echo "==> Waiting for Docker engine…" >&2
    for j in $(seq 1 45); do
      if docker info &>/dev/null; then
        echo "==> Docker engine is ready." >&2
        return 0
      fi
      sleep 1
    done
  fi

  cat >&2 <<'EOF'
Cannot reach the Docker daemon after waiting.

• macOS: Open Docker Desktop from Applications, wait until the whale icon shows
  the engine is running, complete any onboarding / permission dialogs, then run again.

• If you use a VM or remote Docker, set DOCKER_HOST correctly.

EOF
  echo "Diagnostic (first lines of \`docker info\`):" >&2
  docker info 2>&1 | head -8 >&2
  exit 1
}

compose() {
  ensure_docker_engine
  if docker compose version &>/dev/null 2>&1; then
    docker compose -f "${ROOT}/docker-compose.yml" "$@"
    return
  fi
  if command -v docker-compose &>/dev/null && docker-compose version &>/dev/null 2>&1; then
    docker-compose -f "${ROOT}/docker-compose.yml" "$@"
    return
  fi
  echo "Docker Compose is not available. Output from \`docker compose version\`:" >&2
  docker compose version 2>&1 | head -10 >&2
  echo "" >&2
  echo "Update Docker Desktop to a recent version (Compose v2 is built in) or install docker-compose." >&2
  exit 1
}

wait_for_tcp() {
  local host="$1" port="$2" label="$3" max="${4:-90}"
  local i
  echo "==> Waiting for ${label} at ${host}:${port}..."
  for i in $(seq 1 "${max}"); do
    if command -v nc &>/dev/null && nc -z "${host}" "${port}" &>/dev/null; then
      return 0
    fi
    sleep 1
  done
  echo "Timed out waiting for ${label}." >&2
  return 1
}

if [[ "${NO_DOCKER}" != true ]]; then
  if ! command -v docker &>/dev/null; then
    if [[ "$(uname -s)" == "Darwin" ]] && [[ -d "/Applications/Docker.app" ]]; then
      echo "Docker CLI not on PATH, but Docker.app is installed." >&2
      echo "Open Docker Desktop once, then: Settings → Advanced → ensure CLI tools / symlinks are enabled." >&2
      echo "Or open the app now:  open -a Docker" >&2
      echo "Then open a new terminal and run:  which docker" >&2
      echo "" >&2
    fi
    cat >&2 <<'EOF'
Docker is not installed or not on your PATH.

This script starts Postgres using docker-compose.yml. Options:

  1) Install Docker Desktop for Mac, start it, then run again:
     https://docs.docker.com/desktop/setup/install/mac-install/

  2) If Postgres is already running locally, skip Docker:
     ./start-all.sh --no-docker
     (set DATABASE_URL in .env first, or use the default localhost URL)

  3) Cursor / IDE terminal: ensure Docker Desktop is running and that `which docker` works in that same terminal.
EOF
    exit 1
  fi

  echo "==> Starting services from docker-compose.yml (Postgres + Redis)"
  compose up -d

  echo "==> Waiting for Postgres (ride_hailing)..."
  ready=false
  for i in $(seq 1 90); do
    if compose exec -T postgres pg_isready -U postgres -d ride_hailing &>/dev/null; then
      ready=true
      break
    fi
    sleep 1
  done
  if [[ "$ready" != true ]]; then
    echo "Postgres did not become ready in time. Try: docker compose logs postgres" >&2
    exit 1
  fi

  echo "==> Waiting for Redis (127.0.0.1:6379)..."
  wait_for_tcp "127.0.0.1" "6379" "Redis" 45 || {
    echo "Redis not reachable on 6379. Try: docker compose logs redis" >&2
    exit 1
  }
else
  echo "==> Skipping Docker (--no-docker). Using DATABASE_URL from .env or defaults."
fi

# Optional .env (do not fail if missing)
if [[ -f .env ]]; then
  set -a
  # shellcheck source=/dev/null
  source .env
  set +a
fi

export DATABASE_URL="${DATABASE_URL:-postgres://postgres:postgres@127.0.0.1:5432/ride_hailing}"
export REDIS_URL="${REDIS_URL:-redis://127.0.0.1:6379}"
export CORS_ORIGIN="${CORS_ORIGIN:-http://localhost:5173}"
# Backend listens here; Vite proxies /v1 and /socket.io to this URL.
API_PORT="${PORT:-4000}"
export VITE_PROXY_TARGET="${VITE_PROXY_TARGET:-http://127.0.0.1:${API_PORT}}"

# After .env: if no docker, wait for DB port to accept connections (best effort)
if [[ "${NO_DOCKER}" == true ]]; then
  _db_url="${DATABASE_URL}"
  _host="127.0.0.1"
  _port="5432"
  if [[ "${_db_url}" =~ @([^/:]+):([0-9]+)/ ]]; then
    _host="${BASH_REMATCH[1]}"
    _port="${BASH_REMATCH[2]}"
  elif [[ "${_db_url}" =~ @([^/]+)/ ]]; then
    _host="${BASH_REMATCH[1]%%:*}"
    if [[ "${BASH_REMATCH[1]}" == *:* ]]; then
      _port="${BASH_REMATCH[1]##*:}"
    fi
  fi
  wait_for_tcp "${_host}" "${_port}" "Postgres" 60 || {
    echo "Could not reach Postgres. Start it or fix DATABASE_URL, then retry." >&2
    exit 1
  }
fi

if ! command -v node &>/dev/null || ! command -v npm &>/dev/null; then
  cat >&2 <<'EOF'
Node.js and npm are required for the API + Vite frontend.

Install or fix PATH, then try again:

  • Homebrew:    brew install node
  • Official:    https://nodejs.org/  (LTS installer)
  • nvm:         curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
                 then: nvm install 20 && nvm use 20
                 Restart the terminal (or run: source ~/.zshrc)

Check with: which node && which npm
EOF
  exit 1
fi

if [[ "$NO_INSTALL" != true ]]; then
  if [[ ! -d node_modules ]]; then
    echo "==> Installing backend dependencies"
    npm install
  fi
  if [[ ! -d frontend/node_modules ]]; then
    echo "==> Installing frontend dependencies"
    (cd frontend && npm install)
  fi
fi

echo "==> Running database migrations"
npm run migrate

cleanup() {
  echo ""
  if [[ "${NO_DOCKER}" == true ]]; then
    echo "==> Stopping backend and frontend (Postgres unchanged)"
  else
    echo "==> Stopping backend and frontend (Postgres container keeps running in Docker)"
  fi
  # Kill background jobs started in this shell
  for j in $(jobs -p 2>/dev/null || true); do
    kill "$j" 2>/dev/null || true
  done
  exit 0
}

trap cleanup INT TERM

echo ""
echo "==> Starting API (npm run dev) and Vite (frontend) — open http://localhost:5173"
echo "    API port: ${API_PORT}  |  Vite proxy: ${VITE_PROXY_TARGET}"
echo "    Redis:    ${REDIS_URL}"
echo "    Press Ctrl+C to stop API + Vite only."
echo ""

npm run dev &
(cd frontend && npm run dev) &
wait
