'use strict';

const { pool } = require('../config/db');

async function create(payload) {
  const {
    riderId,
    pickupAddress,
    pickupLat,
    pickupLng,
    destinationAddress,
    destinationLat,
    destinationLng,
    tier,
    paymentMethod,
    region,
  } = payload;

  const { rows } = await pool.query(
    `INSERT INTO rides
       (rider_id, pickup_address, pickup_lat, pickup_lng,
        destination_address, destination_lat, destination_lng,
        tier, payment_method, region, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'REQUESTED')
     RETURNING *`,
    [
      riderId,
      pickupAddress,
      pickupLat,
      pickupLng,
      destinationAddress,
      destinationLat,
      destinationLng,
      tier,
      paymentMethod,
      region,
    ],
  );
  return rows[0];
}

async function findById(id, client = pool) {
  const { rows } = await client.query('SELECT * FROM rides WHERE id = $1', [id]);
  return rows[0] || null;
}

// Locks ride row so concurrent transitions (accept vs cancel) can't race.
async function findByIdForUpdate(id, client) {
  const { rows } = await client.query(
    'SELECT * FROM rides WHERE id = $1 FOR UPDATE',
    [id],
  );
  return rows[0] || null;
}

async function assignDriver(rideId, driverId, client) {
  const { rows } = await client.query(
    `UPDATE rides
        SET driver_id  = $2,
            status     = 'MATCHED',
            matched_at = NOW()
      WHERE id = $1 AND status = 'REQUESTED'
      RETURNING *`,
    [rideId, driverId],
  );
  return rows[0] || null;
}

async function setStatus(id, status, extraColumns = {}, client = pool) {
  // Build SET clause dynamically for the timestamp column tied to the new state.
  const cols = ['status = $2'];
  const values = [id, status];
  let i = 3;
  for (const [col, val] of Object.entries(extraColumns)) {
    cols.push(`${col} = $${i}`);
    values.push(val);
    i += 1;
  }
  const { rows } = await client.query(
    `UPDATE rides SET ${cols.join(', ')} WHERE id = $1 RETURNING *`,
    values,
  );
  return rows[0] || null;
}

async function listRecent(limit = 25) {
  const { rows } = await pool.query(
    `SELECT * FROM rides ORDER BY requested_at DESC LIMIT $1`,
    [limit],
  );
  return rows;
}

/**
 * Find the rider's currently in-flight ride (if any). Used to restore the UI
 * state when a user reconnects or switches between riders.
 *
 * "Active" = anything that hasn't reached a terminal state (COMPLETED/CANCELLED).
 * If somehow a rider has more than one (shouldn't happen — createRide rejects
 * duplicates; defensive), return the newest.
 */
async function findActiveByRider(riderId) {
  const { rows } = await pool.query(
    `SELECT * FROM rides
      WHERE rider_id = $1
        AND status IN ('REQUESTED', 'MATCHED', 'ACCEPTED', 'STARTED')
      ORDER BY requested_at DESC
      LIMIT 1`,
    [riderId],
  );
  return rows[0] || null;
}

module.exports = {
  create,
  findById,
  findByIdForUpdate,
  assignDriver,
  setStatus,
  listRecent,
  findActiveByRider,
};
