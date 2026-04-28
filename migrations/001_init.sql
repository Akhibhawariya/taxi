-- =====================================================================
-- Ride-Hailing System: Initial Schema
-- Postgres 14+
-- =====================================================================
-- Design notes:
--   - UUIDs for portability across regions and services.
--   - Status fields are CHECKed (acts like an enum but easier to evolve).
--   - Timestamps are timestamptz to keep multi-region semantics correct.
--   - Hot-path queries are covered by composite indexes.
--   - Idempotency keys table prevents duplicate side-effect operations.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------------------------------------------------------------------
-- Riders
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS riders (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name         VARCHAR(100) NOT NULL,
  phone        VARCHAR(20)  NOT NULL UNIQUE,
  email        VARCHAR(120) UNIQUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- Drivers
--   status drives matching eligibility.
--   current_lat/lng cached here for durability; Redis is the hot path.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS drivers (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            VARCHAR(100) NOT NULL,
  phone           VARCHAR(20)  NOT NULL UNIQUE,
  vehicle_number  VARCHAR(20)  NOT NULL UNIQUE,
  status          VARCHAR(20)  NOT NULL DEFAULT 'OFFLINE',
  current_lat     DOUBLE PRECISION,
  current_lng     DOUBLE PRECISION,
  region          VARCHAR(40)  NOT NULL DEFAULT 'default',
  last_seen_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT drivers_status_chk CHECK (
    status IN ('OFFLINE','AVAILABLE','ASSIGNED','ON_TRIP')
  )
);

-- Hot lookup: filter by region + status (matching fallback path)
CREATE INDEX IF NOT EXISTS idx_drivers_region_status
  ON drivers(region, status);

-- ---------------------------------------------------------------------
-- Rides (the rider-facing request entity)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rides (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rider_id           UUID NOT NULL REFERENCES riders(id) ON DELETE RESTRICT,
  driver_id          UUID REFERENCES drivers(id) ON DELETE SET NULL,
  pickup_address     VARCHAR(255) NOT NULL,
  pickup_lat         DOUBLE PRECISION NOT NULL,
  pickup_lng         DOUBLE PRECISION NOT NULL,
  destination_address VARCHAR(255) NOT NULL,
  destination_lat    DOUBLE PRECISION NOT NULL,
  destination_lng    DOUBLE PRECISION NOT NULL,
  tier               VARCHAR(20)  NOT NULL DEFAULT 'STANDARD',
  payment_method     VARCHAR(20)  NOT NULL DEFAULT 'CASH',
  status             VARCHAR(20)  NOT NULL DEFAULT 'REQUESTED',
  region             VARCHAR(40)  NOT NULL DEFAULT 'default',
  requested_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  matched_at         TIMESTAMPTZ,
  accepted_at        TIMESTAMPTZ,
  started_at         TIMESTAMPTZ,
  completed_at       TIMESTAMPTZ,
  cancelled_at       TIMESTAMPTZ,
  CONSTRAINT rides_status_chk CHECK (
    status IN ('REQUESTED','MATCHED','ACCEPTED','STARTED','COMPLETED','CANCELLED')
  ),
  CONSTRAINT rides_tier_chk CHECK (
    tier IN ('STANDARD','PREMIUM','XL')
  ),
  CONSTRAINT rides_payment_chk CHECK (
    payment_method IN ('CASH','CARD','WALLET','UPI')
  )
);

CREATE INDEX IF NOT EXISTS idx_rides_rider     ON rides(rider_id);
CREATE INDEX IF NOT EXISTS idx_rides_driver    ON rides(driver_id);
CREATE INDEX IF NOT EXISTS idx_rides_status    ON rides(status);
-- "active rides per driver" lookup (used to enforce one driver -> one ride):
CREATE UNIQUE INDEX IF NOT EXISTS uq_rides_active_driver
  ON rides(driver_id)
  WHERE status IN ('MATCHED','ACCEPTED','STARTED');

-- ---------------------------------------------------------------------
-- Trips (the operational lifecycle entity, separate from the ride)
--   We keep trips separate so we can keep ride immutable history vs
--   evolving trip state (start/pause/end/fare).
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS trips (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ride_id         UUID NOT NULL UNIQUE REFERENCES rides(id) ON DELETE CASCADE,
  driver_id       UUID NOT NULL REFERENCES drivers(id) ON DELETE RESTRICT,
  status          VARCHAR(20) NOT NULL DEFAULT 'STARTED',
  start_lat       DOUBLE PRECISION,
  start_lng       DOUBLE PRECISION,
  end_lat         DOUBLE PRECISION,
  end_lng         DOUBLE PRECISION,
  distance_km     NUMERIC(8,2),
  duration_sec    INTEGER,
  fare_amount     NUMERIC(10,2),
  currency        VARCHAR(8) NOT NULL DEFAULT 'INR',
  started_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at        TIMESTAMPTZ,
  CONSTRAINT trips_status_chk CHECK (
    status IN ('STARTED','PAUSED','COMPLETED','CANCELLED')
  )
);

CREATE INDEX IF NOT EXISTS idx_trips_driver ON trips(driver_id);
CREATE INDEX IF NOT EXISTS idx_trips_status ON trips(status);

-- ---------------------------------------------------------------------
-- Payments
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ride_id         UUID NOT NULL REFERENCES rides(id) ON DELETE RESTRICT,
  trip_id         UUID REFERENCES trips(id) ON DELETE SET NULL,
  amount          NUMERIC(10,2) NOT NULL,
  currency        VARCHAR(8) NOT NULL DEFAULT 'INR',
  method          VARCHAR(20) NOT NULL,
  status          VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  provider_ref    VARCHAR(120),
  idempotency_key VARCHAR(120) UNIQUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT payments_status_chk CHECK (
    status IN ('PENDING','SUCCESS','FAILED','REFUNDED')
  )
);

CREATE INDEX IF NOT EXISTS idx_payments_ride   ON payments(ride_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);

-- ---------------------------------------------------------------------
-- Idempotency keys (generic, used by ride/payment write APIs)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS idempotency_keys (
  key          VARCHAR(120) PRIMARY KEY,
  scope        VARCHAR(40)  NOT NULL,
  response     JSONB        NOT NULL,
  status_code  INTEGER      NOT NULL,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- =====================================================================
-- Seed minimal data so the app is demoable out of the box.
-- =====================================================================
INSERT INTO riders (id, name, phone, email)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'Rider One', '+910000000001', 'rider1@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'Rider Two', '+910000000002', 'rider2@example.com')
ON CONFLICT (id) DO NOTHING;

INSERT INTO drivers (id, name, phone, vehicle_number, status, current_lat, current_lng, region, last_seen_at)
VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Driver Alpha', '+919000000001', 'KA-01-AA-0001', 'AVAILABLE', 12.9716, 77.5946, 'blr', NOW()),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Driver Bravo', '+919000000002', 'KA-01-AA-0002', 'AVAILABLE', 12.9352, 77.6245, 'blr', NOW()),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'Driver Charlie', '+919000000003', 'KA-01-AA-0003', 'AVAILABLE', 12.9784, 77.6408, 'blr', NOW())
ON CONFLICT (id) DO NOTHING;
