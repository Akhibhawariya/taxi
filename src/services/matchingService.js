'use strict';

const { withTransaction } = require('../config/db');
const env = require('../config/env');
const driverRepo = require('../repositories/driverRepository');
const rideRepo = require('../repositories/rideRepository');
const locationRepo = require('../repositories/locationRepository');
const { DRIVER_STATUS } = require('../constants/driverStatus');
const logger = require('../utils/logger');

/**
 * Read-only: whether any driver in the pickup radius could be assigned right now
 * (AVAILABLE in DB, not on decline cooldown). Used for rider UI hints on refresh.
 */
async function hasAssignableDriverNearby(ride) {
  const allCandidates = await locationRepo.findNearby(
    ride.region,
    ride.pickup_lat,
    ride.pickup_lng,
    env.matching.radiusKm,
    env.matching.maxCandidates,
  );
  for (const candidate of allCandidates) {
    if (await locationRepo.isOnDeclineCooldown(candidate.id)) continue;
    const driver = await driverRepo.findById(candidate.id);
    if (driver && driver.status === DRIVER_STATUS.AVAILABLE) return true;
  }
  return false;
}

/**
 * Find the nearest AVAILABLE driver and assign the ride to them inside a
 * single transaction. Concurrency-safe via SELECT FOR UPDATE on the driver row
 * and the partial unique index on rides(driver_id) WHERE status IN active.
 */
async function matchRide(ride, excludeDriverIds = []) {
  const allCandidates = await locationRepo.findNearby(
    ride.region,
    ride.pickup_lat,
    ride.pickup_lng,
    env.matching.radiusKm,
    env.matching.maxCandidates,
  );

  const candidates = excludeDriverIds.length
    ? allCandidates.filter((c) => !excludeDriverIds.includes(c.id))
    : allCandidates;

  if (candidates.length === 0) {
    logger.info('No nearby drivers in Redis index', { rideId: ride.id });
    return { matched: false, reason: 'NO_NEARBY' };
  }

  // Walk candidates in distance order and try to lock-and-assign one of them.
  for (const candidate of candidates) {
    try {
      // Skip drivers that recently declined a ride (Redis cooldown key present).
      if (await locationRepo.isOnDeclineCooldown(candidate.id)) continue;

      const result = await withTransaction(async (client) => {
        const driver = await driverRepo.findByIdForUpdate(candidate.id, client);
        if (!driver) return null;
        if (driver.status !== DRIVER_STATUS.AVAILABLE) return null;

        const updatedRide = await rideRepo.assignDriver(ride.id, driver.id, client);
        if (!updatedRide) return null; // ride no longer REQUESTED (cancelled/already matched)

        await driverRepo.updateStatus(driver.id, DRIVER_STATUS.ASSIGNED, client);

        return { ride: updatedRide, driver };
      });

      if (result) {
        // Reflect in Redis hot-path so this driver isn't picked again until released.
        await locationRepo.setStatus(result.driver.id, DRIVER_STATUS.ASSIGNED);
        return { matched: true, ...result };
      }
    } catch (err) {
      logger.warn('Match attempt failed, trying next candidate', {
        rideId: ride.id,
        candidate: candidate.id,
        err: err.message,
      });
    }
  }

  return { matched: false, reason: 'NO_AVAILABLE_DRIVER' };
}

module.exports = { matchRide, hasAssignableDriverNearby };
