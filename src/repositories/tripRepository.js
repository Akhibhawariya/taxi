'use strict';

const { pool } = require('../config/db');

async function createForRide(rideId, driverId, startLat, startLng, client = pool) {
  const { rows } = await client.query(
    `INSERT INTO trips (ride_id, driver_id, status, start_lat, start_lng)
     VALUES ($1, $2, 'STARTED', $3, $4)
     RETURNING *`,
    [rideId, driverId, startLat, startLng],
  );
  return rows[0];
}

async function findById(id, client = pool) {
  const { rows } = await client.query('SELECT * FROM trips WHERE id = $1', [id]);
  return rows[0] || null;
}

async function findByRideId(rideId, client = pool) {
  const { rows } = await client.query(
    'SELECT * FROM trips WHERE ride_id = $1 ORDER BY started_at DESC LIMIT 1',
    [rideId],
  );
  return rows[0] || null;
}

async function findByIdForUpdate(id, client) {
  const { rows } = await client.query(
    'SELECT * FROM trips WHERE id = $1 FOR UPDATE',
    [id],
  );
  return rows[0] || null;
}

async function endTrip(id, { endLat, endLng, distanceKm, durationSec, fareAmount }, client = pool) {
  const { rows } = await client.query(
    `UPDATE trips
        SET status      = 'COMPLETED',
            end_lat     = $2,
            end_lng     = $3,
            distance_km = $4,
            duration_sec= $5,
            fare_amount = $6,
            ended_at    = NOW()
      WHERE id = $1 AND status = 'STARTED'
      RETURNING *`,
    [id, endLat, endLng, distanceKm, durationSec, fareAmount],
  );
  return rows[0] || null;
}

async function pauseTrip(id, client = pool) {
  const { rows } = await client.query(
    `UPDATE trips
        SET status = 'PAUSED'
      WHERE id = $1 AND status = 'STARTED'
      RETURNING *`,
    [id],
  );
  return rows[0] || null;
}

async function resumeTrip(id, client = pool) {
  const { rows } = await client.query(
    `UPDATE trips
        SET status = 'STARTED'
      WHERE id = $1 AND status = 'PAUSED'
      RETURNING *`,
    [id],
  );
  return rows[0] || null;
}

async function findReceiptByTripId(tripId) {
  const { rows } = await pool.query(
    `SELECT
       t.id               AS trip_id,
       t.status           AS trip_status,
       t.distance_km,
       t.duration_sec,
       t.fare_amount,
       t.currency,
       t.started_at,
       t.ended_at,
       r.id               AS ride_id,
       r.pickup_address,
       r.destination_address,
       r.tier,
       r.payment_method,
       ri.name            AS rider_name,
       ri.phone           AS rider_phone,
       d.name             AS driver_name,
       d.vehicle_number,
       p.id               AS payment_id,
       p.status           AS payment_status,
       p.provider_ref
     FROM trips t
     JOIN rides   r  ON r.id  = t.ride_id
     JOIN riders  ri ON ri.id = r.rider_id
     JOIN drivers d  ON d.id  = t.driver_id
     LEFT JOIN payments p ON p.ride_id = r.id AND p.status = 'SUCCESS'
    WHERE t.id = $1`,
    [tripId],
  );
  return rows[0] || null;
}

module.exports = {
  createForRide,
  findById,
  findByRideId,
  findByIdForUpdate,
  endTrip,
  pauseTrip,
  resumeTrip,
  findReceiptByTripId,
};
