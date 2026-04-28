# Matching, Lifecycle, Concurrency (Steps 4–7)

## Matching (Step 4)

The hot path is in Redis, durable state is in Postgres.

1. On every driver location ping (1–2/sec/driver):
   - Update `geo:drivers:<region>` (Redis GEO) → O(log N) write.
   - Update `drivers.current_lat/lng/last_seen_at` in Postgres (durable last-known).
2. On a ride request:
   - `GEORADIUS` on the region’s GEO set returns up to N nearest candidates.
   - Service walks them in distance order (already sorted by Redis).
   - First candidate that locks AVAILABLE in a DB transaction wins.

Why this is fast:
- No spatial DB query in the hot path.
- Redis GEORADIUS with `COUNT` typically returns in single-digit ms.
- Claim is a single short transaction (`SELECT FOR UPDATE` + 2 updates).

Failure handling:
- If no candidate locks successfully (busy/stale), service moves on to the next.
- If none succeed, the ride stays `REQUESTED`; matching can be retried (cron, retry queue, or on next driver ping).

## Lifecycle (Step 5)

Ride state machine (enforced in `src/constants/rideStatus.js`):

```
REQUESTED → MATCHED → ACCEPTED → STARTED → COMPLETED
        ↘        ↘         ↘         ↘
                 CANCELLED
```

Trip state machine (smaller, lives only after ACCEPTED):

```
STARTED → COMPLETED
       ↘ CANCELLED
```

Driver state machine:

```
OFFLINE → AVAILABLE → ASSIGNED → ON_TRIP → AVAILABLE
```

Every transition is gated by `canTransition(from, to)` in the service before SQL runs.

## Concurrency & Consistency (Step 6)

Three layers of protection prevent double-booking:

1. **Row locks** — `SELECT ... FOR UPDATE` on the candidate driver row inside the assignment transaction.
2. **Status guards** — `UPDATE rides ... WHERE status = 'REQUESTED'` only flips state if the ride hasn’t been claimed/cancelled.
3. **DB-level safety net** — partial unique index `uq_rides_active_driver` on `rides(driver_id) WHERE status IN ('MATCHED','ACCEPTED','STARTED')` makes it physically impossible for one driver to be on two active rides at the same time.

Idempotency:
- `POST /v1/rides` and `POST /v1/payments` accept `Idempotency-Key` header.
- Middleware stores the response body + status; replays on retry.

## Performance Notes (Step 7)

- **Indexes**: `(region, status)` for the DB fallback path; partial unique to enforce single-active-ride per driver; `idempotency_keys.key` PK.
- **Connection pool**: capped Postgres pool to avoid request stampedes.
- **Redis GEO**: O(log N + M) for nearest queries; way cheaper than spatial SQL at scale.
- **Trip end calculation**: derived in app code instead of triggers (transparent + easy to test).
- **Stateless API**: each instance can scale horizontally; only Redis + Postgres carry state.
- **Region-scoped matching**: keeps writes region-local for multi-region.
