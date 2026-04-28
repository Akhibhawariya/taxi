'use strict';

const { pool } = require('../config/db');

async function findById(id) {
  const { rows } = await pool.query('SELECT * FROM riders WHERE id = $1', [id]);
  return rows[0] || null;
}

async function listAll(limit = 50) {
  const { rows } = await pool.query(
    'SELECT id, name, phone FROM riders ORDER BY created_at DESC LIMIT $1',
    [limit],
  );
  return rows;
}

module.exports = { findById, listAll };
