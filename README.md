# Ride-Hailing System (Interview Build)

A production-style, scaled-down ride-hailing platform built around the assignment’s
multi-region requirements: real-time driver tracking, sub-second matching,
idempotent APIs, and clean trip/payment lifecycles.

- **Backend**: Node.js + Express + PostgreSQL + Redis + Socket.io
- **Frontend**: React (Vite) + plain CSS + Socket.io client

---

## Quick Start

### One command: Docker Postgres + local backend + frontend

Your `docker-compose.yml` runs **Postgres** and **Redis** (host port `6379`). This script brings Compose up, waits for both, runs migrations, then starts **both** `npm run dev` (API) and the Vite dev server in one terminal. **Ctrl+C** stops API + Vite; containers keep running in Docker.

Keep **`docker-compose.yml`**, **`package.json`**, and **`start-all.sh`** in the **project root**. Then:

```bash
chmod +x start-all.sh   # once
./start-all.sh
# or: npm run start:all
```

If you see **`zsh: command not found: npm`**, Node isn’t installed or your PATH doesn’t include it. Install Node LTS (`brew install node` on macOS), or if you use **nvm**, run `nvm install 20` and open a new terminal. Then verify: `which node && which npm`. Prefer **`./start-all.sh`** or **`npm run start:all`**—the script loads **nvm** / **fnm** when needed.

**Homebrew: `/opt/homebrew is not writable`:** something (often `sudo brew`) left `/opt/homebrew` owned by root. One-time fix (enter your Mac password when prompted):

```bash
sudo chown -R "$(whoami)" /opt/homebrew
brew install node
```

If you prefer **not** to touch Homebrew permissions, install Node with **[nvm](https://github.com/nvm-sh/nvm)** (everything under `~/.nvm`) or the **official macOS installer** from https://nodejs.org/.

If **`Docker Compose is required`** or **`Cannot reach the Docker daemon`**, open **Docker Desktop** and wait until the engine is running, then retry. The script also prepends Docker Desktop’s CLI path so `docker compose` is found on Mac.

```bash
./start-all.sh --no-docker
# or: npm run start:all:nodocker
```

Set **`DATABASE_URL`** in `.env` if your Postgres user/database differ from `postgres@127.0.0.1:5432/ride_hailing`.

Optional: `./start-all.sh --no-install` skips dependency installs when `node_modules` already exist.

Ensure `REDIS_URL` matches your setup (default `redis://127.0.0.1:6379` when using Compose). If another process already uses **`6379`**, change the host mapping in `docker-compose.yml` (e.g. `6380:6379`) and set `REDIS_URL=redis://127.0.0.1:6380` in `.env`.

---

### Prerequisites
- Node.js 18+
- PostgreSQL 14+
- Redis 6+

### 1. Create the database

```bash
createdb ride_hailing
```

### 2. Configure env

```bash
cp .env.example .env
# edit DATABASE_URL / REDIS_URL if different
```

### 3. Install + migrate + run backend

```bash
npm install
npm run migrate
npm run dev
# API on http://localhost:4000
```

### 4. Install + run frontend

```bash
cd frontend
npm install
npm run dev
# UI on http://localhost:5173
```

The frontend dev server proxies `/v1` and `/socket.io` to the API.

---

## Live Demo Flow

1. Open the dashboard. The connection dot turns green when Socket.io is up.
2. Click **Ping** on a driver row a couple of times → that driver registers in Redis GEO and goes `AVAILABLE`.
3. Click **Create Ride** with the default form.
4. Watch the event log:
   - `ride_created` → `driver_matched` → ride status flips to `MATCHED`.
5. Click **Accept** on the matched driver → `ride_accepted` + `trip_started`.
6. Click **End Trip** → fare gets calculated, ride goes `COMPLETED`, driver back to `AVAILABLE`.
7. Click **Trigger Payment** → `payment_updated` arrives with `SUCCESS`/`FAILED`.

---

## Project Layout

```
src/
  controllers/   HTTP layer
  services/      business logic, transactions, events
  repositories/  Postgres + Redis access
  routes/        Express routes + Joi validation
  middlewares/   error handling, validation, idempotency
  config/        env / db / redis / socket
  constants/     status enums + transitions
  utils/         logger, AppError, response, distance

migrations/      SQL migrations (run via npm run migrate)
scripts/         migrate.js
docs/            architecture, schema, lifecycle docs
frontend/        Vite + React dashboard
```

## API Surface

| Method | Path | Notes |
| --- | --- | --- |
| `POST` | `/v1/rides` | Create ride. Idempotent via `Idempotency-Key`. |
| `GET`  | `/v1/rides` | List recent rides. |
| `GET`  | `/v1/rides/:id` | Ride detail. |
| `POST` | `/v1/rides/:id/cancel` | Cancel a ride. |
| `GET`  | `/v1/drivers` | List drivers. |
| `POST` | `/v1/drivers/:id/location` | High-frequency location heartbeat. |
| `POST` | `/v1/drivers/:id/accept` | Driver accepts assigned ride. |
| `POST` | `/v1/trips/:id/end` | End trip + calculate fare. |
| `POST` | `/v1/payments` | Trigger payment. Idempotent via `Idempotency-Key`. |
| `GET`  | `/v1/payments/ride/:rideId` | Payments for a ride. |

## Real-time Events

`ride_created`, `driver_matched`, `ride_accepted`, `trip_started`, `trip_completed`,
`payment_updated`, `driver_location_updated`, `driver_status_updated`.

---

## Design Docs

- `docs/01-backend-architecture.md` — folder layout + HLD
- `docs/02-database-design.md` — schema + indexes + relationships
- `docs/03-matching-and-lifecycle.md` — matching, lifecycle, concurrency, perf

---

## Trade-offs (the honest list)

- **Inline matching** in the request path keeps the demo simple. In production this would be a queue worker for back-pressure and fairness.
- **Mock PSP** in `paymentService.callExternalPSP`. Easy to swap with Stripe/Razorpay.
- **Single-region demo** but `region` is a first-class column on drivers/rides, so sharded multi-region is a deployment change, not a refactor.
- **No auth** — out of scope for this assignment. The API is shaped to drop in JWT middleware later.
- **No tests committed** — kept the repo focused on the architecture story; structure (services + repos) is fully unit-test friendly.
