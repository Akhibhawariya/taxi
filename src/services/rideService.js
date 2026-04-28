'use strict';

const { withTransaction } = require('../config/db');
const rideRepo = require('../repositories/rideRepository');
const driverRepo = require('../repositories/driverRepository');
const tripRepo = require('../repositories/tripRepository');
const locationRepo = require('../repositories/locationRepository');
const matchingService = require('./matchingService');
const socketService = require('./socketService');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const { RIDE_STATUS, canTransition } = require('../constants/rideStatus');
const { DRIVER_STATUS } = require('../constants/driverStatus');
const { SOCKET_EVENTS } = require('../constants/socketEvents');
const logger = require('../utils/logger');

async function createRide(payload) {
  const ride = await rideRepo.create({
    ...payload,
    region: payload.region || env.region,
  });

  socketService.emit(SOCKET_EVENTS.RIDE_CREATED, ride);

  // Try to match immediately. Matching itself is fast (Redis-first) so we do
  // it inline; in production this could be queued for fairness/back-pressure.
  const result = await matchingService.matchRide(ride);

  if (result) {
    socketService.emit(SOCKET_EVENTS.DRIVER_MATCHED, {
      rideId: result.ride.id,
      driverId: result.driver.id,
      driverName: result.driver.name,
    });
    return result.ride;
  }

  logger.warn('Ride created but no driver matched immediately', { rideId: ride.id });
  return ride;
}

async function getRide(id) {
  const ride = await rideRepo.findById(id);
  if (!ride) throw new AppError('Ride not found', 404, 'RIDE_NOT_FOUND');
  return ride;
}

async function listRides() {
  return rideRepo.listRecent();
}

/**
 * Driver accepts the assigned ride. Creates the trip and starts it.
 * Concurrency-safe via row locks on ride + driver.
 */
async function acceptRide(driverId, rideId) {
  const result = await withTransaction(async (client) => {
    const ride = await rideRepo.findByIdForUpdate(rideId, client);
    if (!ride) throw new AppError('Ride not found', 404, 'RIDE_NOT_FOUND');
    if (ride.driver_id !== driverId) {
      throw new AppError('Ride not assigned to this driver', 403, 'NOT_ASSIGNED');
    }
    if (!canTransition(ride.status, RIDE_STATUS.ACCEPTED)) {
      throw new AppError(
        `Cannot accept ride in status ${ride.status}`,
        409,
        'INVALID_TRANSITION',
      );
    }

    const driver = await driverRepo.findByIdForUpdate(driverId, client);
    if (!driver) throw new AppError('Driver not found', 404, 'DRIVER_NOT_FOUND');

    // Move ride to ACCEPTED then immediately STARTED. Many real apps split
    // accept and start; we collapse them to keep the demo focused.
    const accepted = await rideRepo.setStatus(
      rideId,
      RIDE_STATUS.ACCEPTED,
      { accepted_at: new Date() },
      client,
    );
    const started = await rideRepo.setStatus(
      rideId,
      RIDE_STATUS.STARTED,
      { started_at: new Date() },
      client,
    );

    const trip = await tripRepo.createForRide(
      rideId,
      driverId,
      driver.current_lat,
      driver.current_lng,
      client,
    );

    await driverRepo.updateStatus(driverId, DRIVER_STATUS.ON_TRIP, client);

    return { ride: started || accepted, trip, driver };
  });

  await locationRepo.setStatus(driverId, DRIVER_STATUS.ON_TRIP);

  socketService.emit(SOCKET_EVENTS.RIDE_ACCEPTED, {
    rideId: result.ride.id,
    driverId,
  });
  socketService.emit(SOCKET_EVENTS.TRIP_STARTED, {
    tripId: result.trip.id,
    rideId: result.ride.id,
    driverId,
  });

  return result;
}

async function cancelRide(rideId) {
  const result = await withTransaction(async (client) => {
    const ride = await rideRepo.findByIdForUpdate(rideId, client);
    if (!ride) throw new AppError('Ride not found', 404, 'RIDE_NOT_FOUND');
    if (!canTransition(ride.status, RIDE_STATUS.CANCELLED)) {
      throw new AppError(
        `Cannot cancel ride in status ${ride.status}`,
        409,
        'INVALID_TRANSITION',
      );
    }

    const cancelled = await rideRepo.setStatus(
      rideId,
      RIDE_STATUS.CANCELLED,
      { cancelled_at: new Date() },
      client,
    );

    if (ride.driver_id) {
      await driverRepo.updateStatus(ride.driver_id, DRIVER_STATUS.AVAILABLE, client);
    }

    return { ride: cancelled, driverId: ride.driver_id };
  });

  if (result.driverId) {
    await locationRepo.setStatus(result.driverId, DRIVER_STATUS.AVAILABLE);
  }
  return result.ride;
}

module.exports = { createRide, getRide, listRides, acceptRide, cancelRide };
