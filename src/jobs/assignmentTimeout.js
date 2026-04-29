'use strict';

const { withTransaction } = require('../config/db');
const { pool } = require('../config/db');
const driverRepo = require('../repositories/driverRepository');
const locationRepo = require('../repositories/locationRepository');
const rideRepo = require('../repositories/rideRepository');
const matchingService = require('../services/matchingService');
const socketService = require('../services/socketService');
const { DRIVER_STATUS } = require('../constants/driverStatus');
const { SOCKET_EVENTS } = require('../constants/socketEvents');
const env = require('../config/env');
const logger = require('../utils/logger');

const POLL_INTERVAL_MS = 10_000; // check every 10 seconds

/**
 * Periodically retry matching for rides stuck in REQUESTED with no driver.
 * This happens when a driver declines / times out and no other driver was
 * available at that instant (e.g. all on cooldown). Once a cooldown expires
 * this loop picks the ride back up automatically — the rider doesn't have to
 * re-submit.
 */
async function retryUnmatchedRequests() {
  let pending;
  try {
    const { rows } = await pool.query(
      `SELECT id FROM rides
        WHERE status = 'REQUESTED'
          AND driver_id IS NULL
          AND requested_at > NOW() - INTERVAL '15 minutes'`,
    );
    pending = rows;
  } catch (err) {
    logger.error('Pending-ride retry query failed', err);
    return;
  }

  for (const row of pending) {
    try {
      const ride = await rideRepo.findById(row.id);
      if (!ride || ride.status !== 'REQUESTED' || ride.driver_id) continue;
      const result = await matchingService.matchRide(ride);
      if (result.matched) {
        socketService.emit(SOCKET_EVENTS.DRIVER_MATCHED, {
          rideId: result.ride.id,
          driverId: result.driver.id,
          driverName: result.driver.name,
        });
        logger.info('Pending ride matched on retry', {
          rideId: result.ride.id,
          driverId: result.driver.id,
        });
      }
    } catch (err) {
      logger.warn('Retry match failed', { rideId: row.id, err: err.message });
    }
  }
}

/**
 * Find rides that have been in MATCHED state longer than ASSIGNMENT_TIMEOUT_SEC
 * and either:
 *   a) the driver never responded (timeout), or
 *   b) the driver declined (future: explicit decline endpoint).
 *
 * On timeout: ride rolls back to REQUESTED so a new driver can be matched,
 * and the driver is freed back to AVAILABLE.
 *
 * This runs as a lightweight in-process interval. In production it should be
 * a separate worker or a pg_cron job so it survives API server restarts.
 */
async function checkTimeouts() {
  let timedOut;
  try {
    const { rows } = await pool.query(
      `SELECT id, driver_id
         FROM rides
        WHERE status = 'MATCHED'
          AND matched_at < NOW() - ($1 || ' seconds')::INTERVAL`,
      [env.matching.assignmentTimeoutSec],
    );
    timedOut = rows;
  } catch (err) {
    logger.error('Assignment timeout query failed', err);
    return;
  }

  if (timedOut.length === 0) return;

  logger.info('Assignment timeout: expiring stale MATCHED rides', { count: timedOut.length });

  for (const row of timedOut) {
    try {
      await withTransaction(async (client) => {
        // Re-read inside transaction to guard against concurrent accept.
        const { rows: fresh } = await client.query(
          `SELECT id, driver_id, status FROM rides WHERE id = $1 FOR UPDATE`,
          [row.id],
        );
        if (!fresh[0] || fresh[0].status !== 'MATCHED') return; // already moved on

        await client.query(
          `UPDATE rides
              SET status     = 'REQUESTED',
                  driver_id  = NULL,
                  matched_at = NULL
            WHERE id = $1`,
          [row.id],
        );

        if (fresh[0].driver_id) {
          await driverRepo.updateStatus(fresh[0].driver_id, DRIVER_STATUS.AVAILABLE, client);
        }
      });

      if (row.driver_id) {
        await locationRepo.setStatus(row.driver_id, DRIVER_STATUS.AVAILABLE);
        // 60-second cooldown so this driver doesn't immediately grab the same ride.
        await locationRepo.setDeclineCooldown(row.driver_id, 60);
        socketService.emit(SOCKET_EVENTS.DRIVER_STATUS_UPDATED, {
          driverId: row.driver_id,
          status: DRIVER_STATUS.AVAILABLE,
          reason: 'assignment_timeout',
        });
      }

      socketService.emit('ride_assignment_expired', {
        rideId: row.id,
        reason: 'Driver did not respond within the assignment window.',
      });

      logger.info('Ride timed out, returned to REQUESTED', { rideId: row.id, driverId: row.driver_id });

      // Attempt immediate rematch with a different driver (excluding the one who timed out).
      try {
        const freshRide = await rideRepo.findById(row.id);
        if (freshRide && freshRide.status === 'REQUESTED') {
          const matchResult = await matchingService.matchRide(
            freshRide,
            row.driver_id ? [row.driver_id] : [],
          );
          if (matchResult.matched) {
            socketService.emit(SOCKET_EVENTS.DRIVER_MATCHED, {
              rideId: matchResult.ride.id,
              driverId: matchResult.driver.id,
              driverName: matchResult.driver.name,
            });
            logger.info('Ride re-matched after timeout', {
              rideId: matchResult.ride.id,
              newDriverId: matchResult.driver.id,
            });
          }
        }
      } catch (rematchErr) {
        logger.warn('Re-match after timeout failed', { rideId: row.id, err: rematchErr.message });
      }
    } catch (err) {
      logger.error('Failed to expire ride assignment', { rideId: row.id, err: err.message });
    }
  }
}

/**
 * Auto-cancel REQUESTED rides older than 5 minutes that still have no driver.
 * These are typically rides where matching never succeeded (no drivers nearby
 * for a long time) — letting them linger forever pollutes the rider's
 * "active ride" view across reloads / rider switches.
 */
async function autoCancelStaleRequests() {
  try {
    const { rows } = await pool.query(
      `UPDATE rides
          SET status       = 'CANCELLED',
              cancelled_at = NOW()
        WHERE status      = 'REQUESTED'
          AND driver_id IS NULL
          AND requested_at < NOW() - INTERVAL '5 minutes'
        RETURNING id, rider_id`,
    );
    if (rows.length) {
      logger.info('Auto-cancelled stale REQUESTED rides', { count: rows.length });
      for (const row of rows) {
        socketService.emit(SOCKET_EVENTS.RIDE_CANCELLED, {
          rideId: row.id,
          riderId: row.rider_id,
          reason: 'No driver could be matched within the search window.',
        });
      }
    }
  } catch (err) {
    logger.error('Auto-cancel stale-REQUESTED query failed', { err: err.message });
  }
}

async function tick() {
  await checkTimeouts();
  await retryUnmatchedRequests();
  await autoCancelStaleRequests();
}

function start() {
  logger.info('Assignment timeout + retry job started', {
    intervalMs: POLL_INTERVAL_MS,
    timeoutSec: env.matching.assignmentTimeoutSec,
  });
  const handle = setInterval(tick, POLL_INTERVAL_MS);
  // Don't block process exit.
  handle.unref();
  return handle;
}

module.exports = { start, checkTimeouts, retryUnmatchedRequests, autoCancelStaleRequests };
