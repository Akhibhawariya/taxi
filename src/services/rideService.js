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

const ratingRepo = require('../repositories/ratingRepository');

async function enrichNoDriverHint(ride) {
  if (!ride || ride.status !== 'REQUESTED' || ride.driver_id) return ride;
  const hasIdle = await matchingService.hasAssignableDriverNearby(ride);
  return { ...ride, no_driver_available_now: !hasIdle };
}

async function enrichRideRating(ride) {
  if (!ride || ride.status !== 'COMPLETED') return ride;
  const row = await ratingRepo.findByRide(ride.id);
  if (!row) return { ...ride, rider_rating: null };
  return {
    ...ride,
    rider_rating: {
      rating: row.rating,
      comment: row.comment,
    },
  };
}

async function createRide(payload) {
  const existing = await rideRepo.findActiveByRider(payload.riderId);
  if (existing) {
    throw new AppError(
      'You already have an active ride. Finish or cancel it before booking another.',
      409,
      'RIDER_ACTIVE_RIDE_EXISTS',
    );
  }

  const ride = await rideRepo.create({
    ...payload,
    region: payload.region || env.region,
  });

  socketService.emit(SOCKET_EVENTS.RIDE_CREATED, ride);

  // Try to match immediately. Matching itself is fast (Redis-first) so we do
  // it inline; in production this could be queued for fairness/back-pressure.
  const result = await matchingService.matchRide(ride);

  if (result.matched) {
    socketService.emit(SOCKET_EVENTS.DRIVER_MATCHED, {
      rideId: result.ride.id,
      driverId: result.driver.id,
      driverName: result.driver.name,
    });
    return result.ride;
  }

  logger.warn('Ride created but no driver matched immediately', {
    rideId: ride.id,
    reason: result.reason,
  });
  return { ...ride, no_driver_available_now: true };
}

async function getRide(id) {
  let ride = await rideRepo.findById(id);
  if (!ride) throw new AppError('Ride not found', 404, 'RIDE_NOT_FOUND');
  ride = await enrichNoDriverHint(ride);
  ride = await enrichRideRating(ride);
  return ride;
}

async function listRides() {
  return rideRepo.listRecent();
}

async function getActiveRideForRider(riderId) {
  let ride = await rideRepo.findActiveByRider(riderId);
  if (!ride) return null;

  ride = await enrichNoDriverHint(ride);
  ride = await enrichRideRating(ride);

  // Bundle the trip for ACCEPTED/STARTED rides so the UI can resume control
  // (pause/resume/end actions) after the rider switches tabs or accounts.
  if (['ACCEPTED', 'STARTED'].includes(ride.status)) {
    const trip = await tripRepo.findByRideId(ride.id);
    return { ...ride, trip };
  }

  return ride;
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

  socketService.emit(SOCKET_EVENTS.RIDE_CANCELLED, {
    rideId: result.ride.id,
    riderId: result.ride.rider_id,
    reason: 'cancelled_by_rider',
  });

  return result.ride;
}

/**
 * Driver declines the MATCHED ride.
 * Resets the ride to REQUESTED, frees the driver, then attempts to rematch
 * with a different driver (excluding the one who declined).
 */
async function declineRide(rideId) {
  let declinedDriverId;

  await withTransaction(async (client) => {
    const ride = await rideRepo.findByIdForUpdate(rideId, client);
    if (!ride) throw new AppError('Ride not found', 404, 'RIDE_NOT_FOUND');
    if (!canTransition(ride.status, RIDE_STATUS.REQUESTED)) {
      throw new AppError(
        `Cannot decline ride in status ${ride.status}`,
        409,
        'INVALID_TRANSITION',
      );
    }

    declinedDriverId = ride.driver_id;

    // Reset ride back to REQUESTED and clear the driver assignment.
    await client.query(
      `UPDATE rides SET status='REQUESTED', driver_id=NULL, matched_at=NULL WHERE id=$1`,
      [rideId],
    );

    if (declinedDriverId) {
      await driverRepo.updateStatus(declinedDriverId, DRIVER_STATUS.AVAILABLE, client);
    }
  });

  if (declinedDriverId) {
    await locationRepo.setStatus(declinedDriverId, DRIVER_STATUS.AVAILABLE);
    // 60-second cooldown: this driver won't be matched again for 60s so the
    // re-match and subsequent ride requests go to a different driver.
    await locationRepo.setDeclineCooldown(declinedDriverId, 60);
    socketService.emit(SOCKET_EVENTS.DRIVER_STATUS_UPDATED, {
      driverId: declinedDriverId,
      status: DRIVER_STATUS.AVAILABLE,
    });
  }

  // Attempt immediate rematch with a different driver.
  const freshRide = await rideRepo.findById(rideId);
  const result = await matchingService.matchRide(
    freshRide,
    declinedDriverId ? [declinedDriverId] : [],
  );

  if (result.matched) {
    socketService.emit(SOCKET_EVENTS.DRIVER_MATCHED, {
      rideId: result.ride.id,
      driverId: result.driver.id,
      driverName: result.driver.name,
    });
    return result.ride;
  }

  // No alternative driver available right now. Tell every connected client
  // so they refresh and stop showing the old (now-stale) match.
  // The assignment-timeout job will keep retrying every 10s until a driver
  // becomes available.
  socketService.emit('ride_assignment_expired', {
    rideId,
    reason: 'No alternative driver available — searching again shortly.',
  });

  logger.warn('Ride declined — no alternative driver found immediately', { rideId });
  return enrichNoDriverHint(freshRide);
}

module.exports = {
  createRide,
  getRide,
  listRides,
  getActiveRideForRider,
  acceptRide,
  cancelRide,
  declineRide,
};
