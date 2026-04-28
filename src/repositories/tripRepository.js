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

module.exports = { createForRide, findById, findByRideId, findByIdForUpdate, endTrip };
