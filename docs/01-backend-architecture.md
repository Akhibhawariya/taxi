# Backend Architecture (Step 1)

This document defines the backend structure and high-level flow for the ride-hailing assignment.
It is intentionally simple, interview-friendly, and production-minded.

## Assignment Constraints (from problem statement)

- Driver location updates at high frequency (1-2/sec per driver)
- Driver-rider matching under 1s p95
- Idempotent APIs for critical operations
- Clean trip/assignment state transitions
- Concurrency-safe driver allocation
- Multi-region mindset with region-local writes

## Proposed Backend Folder Structure

```text
src/
  controllers/   # HTTP layer: request/response mapping
  services/      # Business logic and orchestration
  repositories/  # DB/Redis data access
  models/        # Domain model mappings and DTO helpers
  routes/        # API route registration
  middlewares/   # Validation, error handling, idempotency
  utils/         # Shared helpers (time, distance, response builders)
  config/        # Env, db, redis, socket, monitoring configs
  constants/     # Status enums and other constants
docs/
  01-backend-architecture.md
```

## Layered Architecture (Controller -> Service -> Repository)

### 1) Controller Layer
- Accepts/validates input (via middleware)
- Calls service methods
- Returns stable API response contracts
- No business logic beyond input/output adaptation

### 2) Service Layer
- Implements ride lifecycle rules
- Orchestrates matching, state transitions, and payment triggers
- Handles transactions for consistency-critical operations
- Emits domain events for Socket.io notifications

### 3) Repository Layer
- Encapsulates Postgres queries
- Encapsulates Redis reads/writes for fast driver lookups
- No business decisions, only persistence access

This separation makes the code easy to test, easy to explain in interviews, and scalable for team development.

## Core Components (HLD View)

1. **API Service (Express)**  
   Stateless API servers behind a load balancer.

2. **PostgreSQL (Transactional Source of Truth)**  
   Stores riders, drivers, rides, trips, payments, and state transitions.

3. **Redis (Low-latency Operational Data)**  
   Stores active driver availability and latest location index for quick matching.

4. **Socket.io Gateway**  
   Emits real-time ride/trip events to frontend dashboard.

5. **External Payment Provider Adapter**  
   Handles payment initiation and status callbacks/retries.

6. **Monitoring (New Relic)**  
   Tracks latency, error rates, and slow DB calls.

## High-Level End-to-End Flow

### Ride Request -> Matching -> Driver Accept -> Trip Start -> Trip End -> Payment

1. **Ride Request**
   - Rider calls `POST /v1/rides` with pickup, destination, tier, and payment method.
   - API validates request and writes ride in `REQUESTED` state (Postgres).
   - Service initiates matching (Redis-first, DB fallback).

2. **Driver Matching**
   - Service reads nearby **AVAILABLE** drivers from Redis location index.
   - Applies simple ranking (distance first; tie-break by last_assigned_at).
   - Attempts assignment inside DB transaction to prevent double-booking.
   - On success, ride -> `MATCHED`, driver -> `ASSIGNED`.
   - Emits `driver_matched`.

3. **Driver Accept**
   - Driver calls `POST /v1/drivers/:id/accept`.
   - Service verifies assignment ownership and timeout validity.
   - Ride -> `ACCEPTED`, trip record created (or activated), driver -> `ON_TRIP`.
   - Emits `trip_started` once trip start is confirmed.

4. **Trip Start / In Progress**
   - Trip lifecycle moves from `ACCEPTED` to `STARTED`.
   - Periodic location updates continue for tracking and ETA refinement.

5. **Trip End**
   - Driver calls `POST /v1/trips/:id/end`.
   - Service calculates fare, marks trip `COMPLETED`, releases driver back to `AVAILABLE`.
   - Ride -> `COMPLETED`.
   - Emits `trip_completed`.

6. **Payment**
   - Service calls payment adapter via `POST /v1/payments` or auto-trigger.
   - Payment status persisted with idempotency keys and retries.
   - Receipt/notification can be emitted asynchronously.

## Multi-Region Posture (Simple but Realistic)

- Keep rider/driver writes in the nearest region for low latency.
- Match within the same region by default.
- Replicate only required global metadata asynchronously.
- If no nearby driver in region, optionally expand search radius before cross-region fallback.

This preserves responsiveness and avoids hard dependencies on cross-region writes.

## Why This Is Interview-Ready

- Clear separation of concerns (easy to reason about and demo)
- Practical use of Postgres + Redis for consistency + speed
- Explicit lifecycle states and transaction boundaries
- Balanced design: scalable without premature complexity
