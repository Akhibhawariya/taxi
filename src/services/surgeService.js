'use strict';

const { pool } = require('../config/db');
const redis = require('../config/redis');
const logger = require('../utils/logger');

/**
 * Dynamic surge pricing.
 *
 * Surge multiplier = f(demand / supply) per region, cached in Redis for
 * SURGE_TTL_SEC seconds so every incoming ride doesn't hit Postgres.
 *
 * Tiers:
 *   ratio < 0.5  → 1.0x  (plenty of drivers)
 *   ratio < 1.0  → 1.2x  (moderate demand)
 *   ratio < 2.0  → 1.5x  (high demand)
 *   ratio < 3.0  → 2.0x  (very high demand)
 *   ratio >= 3.0 → 2.5x  (surge cap — riders still see a price, drivers are incentivised)
 */

const SURGE_TTL_SEC = parseInt(process.env.SURGE_TTL_SEC || '30', 10);

const SURGE_TABLE = [
  { threshold: 0.5, multiplier: 1.0 },
  { threshold: 1.0, multiplier: 1.2 },
  { threshold: 2.0, multiplier: 1.5 },
  { threshold: 3.0, multiplier: 2.0 },
  { threshold: Infinity, multiplier: 2.5 },
];

function ratioToMultiplier(ratio) {
  for (const row of SURGE_TABLE) {
    if (ratio < row.threshold) return row.multiplier;
  }
  return 2.5;
}

function surgeKey(region) {
  return `surge:multiplier:${region}`;
}

/**
 * Return the current surge multiplier for a region.
 * Uses Redis cache; falls back to live DB query on miss.
 */
async function getSurgeMultiplier(region) {
  try {
    const cached = await redis.get(surgeKey(region));
    if (cached !== null) return parseFloat(cached);
  } catch (err) {
    logger.warn('Surge Redis read failed, computing from DB', { err: err.message, region });
  }

  return computeAndCache(region);
}

/**
 * Recompute the multiplier from Postgres and store it in Redis.
 * Exported separately so the assignment-timeout job can force a refresh.
 */
async function computeAndCache(region) {
  const [demandResult, supplyResult] = await Promise.all([
    pool.query(
      `SELECT COUNT(*) AS cnt FROM rides
        WHERE region = $1 AND status = 'REQUESTED'`,
      [region],
    ),
    pool.query(
      `SELECT COUNT(*) AS cnt FROM drivers
        WHERE region = $1 AND status = 'AVAILABLE'`,
      [region],
    ),
  ]);

  const demand = parseInt(demandResult.rows[0].cnt, 10) || 0;
  const supply = parseInt(supplyResult.rows[0].cnt, 10) || 1; // avoid /0

  const ratio = demand / supply;
  const multiplier = ratioToMultiplier(ratio);

  logger.info('Surge recomputed', { region, demand, supply, ratio: ratio.toFixed(2), multiplier });

  try {
    await redis.set(surgeKey(region), multiplier, 'EX', SURGE_TTL_SEC);
  } catch (err) {
    logger.warn('Surge Redis write failed', { err: err.message });
  }

  return multiplier;
}

/**
 * Return full surge context (multiplier + raw demand/supply) for the dashboard/API.
 */
async function getSurgeContext(region) {
  const [demandResult, supplyResult] = await Promise.all([
    pool.query(
      `SELECT COUNT(*) AS cnt FROM rides WHERE region = $1 AND status = 'REQUESTED'`,
      [region],
    ),
    pool.query(
      `SELECT COUNT(*) AS cnt FROM drivers WHERE region = $1 AND status = 'AVAILABLE'`,
      [region],
    ),
  ]);

  const demand = parseInt(demandResult.rows[0].cnt, 10) || 0;
  const supply = parseInt(supplyResult.rows[0].cnt, 10) || 1;
  const ratio = demand / supply;
  const multiplier = ratioToMultiplier(ratio);

  return {
    region,
    multiplier,
    demand,
    supply,
    ratio: parseFloat(ratio.toFixed(3)),
    cachedFor: `${SURGE_TTL_SEC}s`,
  };
}

module.exports = { getSurgeMultiplier, getSurgeContext, computeAndCache, ratioToMultiplier };
