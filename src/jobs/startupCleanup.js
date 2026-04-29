'use strict';

const { pool } = require('../config/db');
const redis = require('../config/redis');
const logger = require('../utils/logger');

/**
 * Run on every app boot to recover from crashes / dirty test state:
 *
 *   1. Cancel any rides stuck in MATCHED/ACCEPTED/STARTED that have no live
 *      caller looking after them. (We could be smarter; for a demo it's safer
 *      to just cancel — production would re-queue MATCHED ones.)
 *   2. Reset any drivers stuck in ASSIGNED/ON_TRIP that have no corresponding
 *      active ride. They become AVAILABLE so they can take new rides.
 *   3. Clear stale Redis decline-cooldown keys from a previous process —
 *      they would otherwise outlive the rides they were tied to.
 *
 * Safe to run repeatedly. Logs every change so the operator knows what was
 * cleaned up.
 */
async function run() {
  try {
    // 1. Cancel rides stuck in any non-terminal state older than 5 minutes.
    //    This includes REQUESTED — a rider who left a ride unmatched should
    //    not have it linger forever and pollute their "active ride" view.
    const { rows: staleRides } = await pool.query(
      `UPDATE rides
          SET status       = 'CANCELLED',
              cancelled_at = NOW()
        WHERE status IN ('REQUESTED', 'MATCHED', 'ACCEPTED', 'STARTED')
          AND requested_at < NOW() - INTERVAL '5 minutes'
        RETURNING id, status`,
    );
    if (staleRides.length) {
      logger.info('Startup cleanup: cancelled stale rides', { count: staleRides.length });
    }

    // 2. Free any driver that's ASSIGNED/ON_TRIP but has no active ride.
    const { rows: orphaned } = await pool.query(
      `UPDATE drivers
          SET status     = 'AVAILABLE',
              updated_at = NOW()
        WHERE status IN ('ASSIGNED', 'ON_TRIP')
          AND id NOT IN (
            SELECT driver_id FROM rides
             WHERE driver_id IS NOT NULL
               AND status IN ('MATCHED', 'ACCEPTED', 'STARTED')
          )
        RETURNING id, name`,
    );
    if (orphaned.length) {
      logger.info('Startup cleanup: freed orphaned drivers', {
        count: orphaned.length,
        drivers: orphaned.map((d) => d.name),
      });

      // Mirror to Redis so the matching hot-path is consistent.
      await Promise.all(
        orphaned.map((d) => redis.set(`driver:status:${d.id}`, 'AVAILABLE', 'EX', 300)),
      );
    }

    // 3. Clear all decline-cooldown keys from previous processes.
    let cursor = '0';
    let cleared = 0;
    do {
      const [next, keys] = await redis.scan(
        cursor, 'MATCH', 'driver:decline_cooldown:*', 'COUNT', 100,
      );
      cursor = next;
      if (keys.length) {
        await redis.del(...keys);
        cleared += keys.length;
      }
    } while (cursor !== '0');

    if (cleared > 0) {
      logger.info('Startup cleanup: cleared decline cooldowns', { count: cleared });
    }
  } catch (err) {
    logger.error('Startup cleanup failed (continuing anyway)', { err: err.message });
  }
}

module.exports = { run };
