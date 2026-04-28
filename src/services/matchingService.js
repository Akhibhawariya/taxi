'use strict';

const { withTransaction } = require('../config/db');
const env = require('../config/env');
const driverRepo = require('../repositories/driverRepository');
const rideRepo = require('../repositories/rideRepository');
const locationRepo = require('../repositories/locationRepository');
const { DRIVER_STATUS } = require('../constants/driverStatus');
const logger = require('../utils/logger');

/**
 * Find the nearest AVAILABLE driver and assign the ride to them inside a
 * single transaction. Concurrency-safe via SELECT FOR UPDATE on the driver row
 * and the partial unique index on rides(driver_id) WHERE status IN active.
 *
 * Returns { ride, driverId } on success, or null if no driver could be matched.
 */
async function matchRide(ride) {
  const candidates = await locationRepo.findNearby(
    ride.region,
    ride.pickup_lat,
    ride.pickup_lng,
    env.matching.radiusKm,
    env.matching.maxCandidates,
  );

  if (candidates.length === 0) {
    logger.info('No nearby drivers in Redis index', { rideId: ride.id });
    return null;
  }

  // Walk candidates in distance order and try to lock-and-assign one of them.
  for (const candidate of candidates) {
    try {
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
        return result;
      }
    } catch (err) {
      logger.warn('Match attempt failed, trying next candidate', {
        rideId: ride.id,
        candidate: candidate.id,
        err: err.message,
      });
    }
  }

  return null;
}

module.exports = { matchRide };
