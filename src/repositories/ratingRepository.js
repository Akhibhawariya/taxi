'use strict';

const { pool } = require('../config/db');

async function create({ rideId, driverId, riderId, rating, comment }, client = pool) {
  const { rows } = await client.query(
    `INSERT INTO ride_ratings (ride_id, driver_id, rider_id, rating, comment)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [rideId, driverId, riderId, rating, comment || null],
  );
  return rows[0];
}

async function findByRide(rideId) {
  const { rows } = await pool.query(
    `SELECT * FROM ride_ratings WHERE ride_id = $1`,
    [rideId],
  );
  return rows[0] || null;
}

async function findByDriver(driverId, limit = 50) {
  const { rows } = await pool.query(
    `SELECT rr.*, r.pickup_address, r.destination_address
       FROM ride_ratings rr
       JOIN rides r ON r.id = rr.ride_id
      WHERE rr.driver_id = $1
      ORDER BY rr.created_at DESC
      LIMIT $2`,
    [driverId, limit],
  );
  return rows;
}

/**
 * Recalculate and persist the driver's average rating.
 * Called inside the same transaction that inserts the rating row.
 */
async function refreshDriverAverage(driverId, client = pool) {
  const { rows } = await client.query(
    `UPDATE drivers
        SET rating_avg   = sub.avg_val,
            rating_count = sub.cnt,
            updated_at   = NOW()
       FROM (
         SELECT AVG(rating)::NUMERIC(3,2) AS avg_val,
                COUNT(*)::INTEGER         AS cnt
           FROM ride_ratings
          WHERE driver_id = $1
       ) sub
      WHERE id = $1
      RETURNING rating_avg, rating_count`,
    [driverId],
  );
  return rows[0];
}

module.exports = { create, findByRide, findByDriver, refreshDriverAverage };
