# Database Design (Step 2)

PostgreSQL is the source of truth. Redis only holds hot, ephemeral data
(driver geo + availability) for low-latency matching.

## Tables and Why They Exist

### `riders`
Identity for the rider side. Kept lightweight since rider profile is not the bottleneck.

### `drivers`
Driver identity + last known location + current `status`
(`OFFLINE | AVAILABLE | ASSIGNED | ON_TRIP`).
We keep `current_lat/lng` here for durability and historical/audit queries;
the *real* matching happens off the Redis geo index.

### `rides`
The rider-facing request. Has the full ride status machine
(`REQUESTED | MATCHED | ACCEPTED | STARTED | COMPLETED | CANCELLED`)
and pickup/destination data. This is the entity rider-facing APIs return.

### `trips`
The operational lifecycle entity, kept separate from `rides`.
Why two tables instead of one?
- `rides` captures the *intent + history* (immutable-ish facts).
- `trips` captures the *execution* (start/pause/end/fare).
- Cleaner state machines on each side, simpler queries, fewer NULLs.

### `payments`
One row per payment attempt. Carries `idempotency_key` so PSP retries don’t
double-charge. `provider_ref` stores the external transaction id for reconciliation.

### `idempotency_keys`
Generic key/response store used by write APIs (`POST /v1/rides`, `POST /v1/payments`)
to safely return the same response on client retries.

## Relationships

```
riders 1───* rides *───1 drivers
              │
              └── 1 trip per ride (rides.id ↔ trips.ride_id)
              └── 0..N payments per ride
```

- `rides.driver_id` is nullable until matching succeeds.
- `trips.ride_id` is `UNIQUE` → exactly one trip per ride.
- `payments.ride_id` is required so we can reconcile.

## Indexes (and the queries they protect)

| Index | Query it serves |
| --- | --- |
| `idx_drivers_region_status` | "available drivers in region X" (DB fallback path for matching) |
| `idx_rides_rider` | "rides for rider X" history view |
| `idx_rides_driver` | "rides for driver X" |
| `idx_rides_status` | dashboard / monitoring filters |
| `uq_rides_active_driver` (partial unique) | guarantees **one driver → one active ride** at the DB level |
| `idx_trips_driver`, `idx_trips_status` | active-trip and dashboard lookups |
| `idx_payments_ride`, `idx_payments_status` | payment reconciliation and retries |
| `payments.idempotency_key UNIQUE` | dedupe payment retries |

## Concurrency / Consistency Story

- Driver assignment uses a DB transaction with `SELECT ... FOR UPDATE` on the
  candidate driver row plus the partial unique index on
  active rides → impossible for two riders to grab the same driver.
- Status transitions are validated in the service layer using a tiny
  state-machine helper; invalid transitions are rejected before the SQL is run.
- Idempotency keys make `POST /v1/rides` and `POST /v1/payments`
  safe to retry from clients/PSPs.

## Multi-Region Note

`drivers.region` and `rides.region` exist on day one. The matching path is
region-scoped, so writes stay region-local and the schema is ready for
region-sharded deployments without changes.
