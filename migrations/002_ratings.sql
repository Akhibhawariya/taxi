-- =====================================================================
-- Migration 002: idempotency_keys enhancements + driver ratings
-- =====================================================================

-- Add processing flag for reserve-before-execute idempotency pattern.
ALTER TABLE idempotency_keys
  ADD COLUMN IF NOT EXISTS processing BOOLEAN NOT NULL DEFAULT false;

-- =====================================================================
-- Driver ratings (bonus feature)
-- =====================================================================
-- Riders can rate a driver (1–5 stars) after a COMPLETED ride.
-- One rating per ride (enforced by UNIQUE on ride_id).
-- Driver's average rating is maintained in a denormalised column on drivers
-- for fast reads (no aggregation on hot paths).
-- =====================================================================

-- Denormalised rating columns on drivers
ALTER TABLE drivers
  ADD COLUMN IF NOT EXISTS rating_avg   NUMERIC(3,2) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS rating_count INTEGER      NOT NULL DEFAULT 0;

-- Ratings table
CREATE TABLE IF NOT EXISTS ride_ratings (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ride_id     UUID NOT NULL UNIQUE REFERENCES rides(id) ON DELETE CASCADE,
  driver_id   UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  rider_id    UUID NOT NULL REFERENCES riders(id)  ON DELETE CASCADE,
  rating      SMALLINT NOT NULL,
  comment     VARCHAR(500),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ride_ratings_score_chk CHECK (rating BETWEEN 1 AND 5)
);

CREATE INDEX IF NOT EXISTS idx_ride_ratings_driver ON ride_ratings(driver_id);
CREATE INDEX IF NOT EXISTS idx_ride_ratings_rider  ON ride_ratings(rider_id);
