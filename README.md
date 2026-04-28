# Ride-Hailing System (Interview Build)

A production-style, scaled-down ride-hailing platform built around the assignment’s
multi-region requirements: real-time driver tracking, sub-second matching,
idempotent APIs, and clean trip/payment lifecycles.

- **Backend**: Node.js + Express + PostgreSQL + Redis + Socket.io
- **Frontend**: React (Vite) + plain CSS + Socket.io client

---

## Quick Start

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
