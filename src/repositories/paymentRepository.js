'use strict';

const { pool } = require('../config/db');

async function create(payload, client = pool) {
  const { rideId, tripId, amount, currency, method, idempotencyKey } = payload;
  const { rows } = await client.query(
    `INSERT INTO payments
       (ride_id, trip_id, amount, currency, method, status, idempotency_key)
     VALUES ($1,$2,$3,$4,$5,'PENDING',$6)
     ON CONFLICT (idempotency_key) DO UPDATE SET amount = EXCLUDED.amount
     RETURNING *`,
    [rideId, tripId, amount, currency, method, idempotencyKey || null],
  );
  return rows[0];
}

async function findById(id) {
  const { rows } = await pool.query('SELECT * FROM payments WHERE id = $1', [id]);
  return rows[0] || null;
}

async function findByRide(rideId) {
  const { rows } = await pool.query(
    `SELECT * FROM payments WHERE ride_id = $1 ORDER BY created_at DESC`,
    [rideId],
  );
  return rows;
}

async function setStatus(id, status, providerRef, client = pool) {
  const { rows } = await client.query(
    `UPDATE payments
        SET status = $2,
            provider_ref = COALESCE($3, provider_ref),
            updated_at = NOW()
      WHERE id = $1
      RETURNING *`,
    [id, status, providerRef || null],
  );
  return rows[0] || null;
}

module.exports = { create, findById, findByRide, setStatus };
