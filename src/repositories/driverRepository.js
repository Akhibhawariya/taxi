'use strict';

const { pool } = require('../config/db');

async function findById(id, client = pool) {
  const { rows } = await client.query('SELECT * FROM drivers WHERE id = $1', [id]);
  return rows[0] || null;
}

// Lock the driver row inside a transaction. Used to safely change status
// during assignment without losing to a concurrent ride.
async function findByIdForUpdate(id, client) {
  const { rows } = await client.query(
    'SELECT * FROM drivers WHERE id = $1 FOR UPDATE',
    [id],
  );
  return rows[0] || null;
}

async function listAll(limit = 100) {
  const { rows } = await pool.query(
    `SELECT id, name, vehicle_number, status, current_lat, current_lng, region, last_seen_at
       FROM drivers
       ORDER BY status, name
       LIMIT $1`,
    [limit],
  );
  return rows;
}

async function findAvailableInRegion(region, limit = 20) {
  const { rows } = await pool.query(
    `SELECT id, current_lat, current_lng FROM drivers
      WHERE region = $1 AND status = 'AVAILABLE'
      LIMIT $2`,
    [region, limit],
  );
  return rows;
}

async function updateLocation(id, lat, lng) {
  await pool.query(
    `UPDATE drivers
        SET current_lat = $2,
            current_lng = $3,
            last_seen_at = NOW(),
            updated_at = NOW()
      WHERE id = $1`,
    [id, lat, lng],
  );
}

async function updateStatus(id, status, client = pool) {
  await client.query(
    `UPDATE drivers
        SET status = $2,
            updated_at = NOW()
      WHERE id = $1`,
    [id, status],
  );
}

module.exports = {
  findById,
  findByIdForUpdate,
  listAll,
  findAvailableInRegion,
  updateLocation,
  updateStatus,
};
