'use strict';

const { withTransaction } = require('../config/db');
const tripRepo = require('../repositories/tripRepository');
const rideRepo = require('../repositories/rideRepository');
const driverRepo = require('../repositories/driverRepository');
const locationRepo = require('../repositories/locationRepository');
const socketService = require('./socketService');
const AppError = require('../utils/AppError');
const { RIDE_STATUS, canTransition } = require('../constants/rideStatus');
const { DRIVER_STATUS } = require('../constants/driverStatus');
const { SOCKET_EVENTS } = require('../constants/socketEvents');
const { haversineKm } = require('../utils/distance');

// Simple, transparent fare model. Easy to tweak/explain in interviews.
const FARE = {
  base: 40,
  perKm: 12,
  perMin: 1.5,
  surge: { STANDARD: 1.0, PREMIUM: 1.4, XL: 1.6 },
  currency: 'INR',
};

function calculateFare({ distanceKm, durationSec, tier }) {
  const minutes = (durationSec || 0) / 60;
  const surge = FARE.surge[tier] || 1.0;
  const raw = FARE.base + distanceKm * FARE.perKm + minutes * FARE.perMin;
  return Math.round(raw * surge * 100) / 100;
}

/**
 * End the trip:
 *   - lock trip + ride + driver
 *   - compute distance/duration/fare
 *   - mark trip COMPLETED, ride COMPLETED, driver AVAILABLE
 */
async function endTrip(tripId, { endLat, endLng }) {
  const result = await withTransaction(async (client) => {
    const trip = await tripRepo.findByIdForUpdate(tripId, client);
    if (!trip) throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');
    if (trip.status !== 'STARTED') {
      throw new AppError(`Cannot end trip in status ${trip.status}`, 409, 'INVALID_TRANSITION');
    }

    const ride = await rideRepo.findByIdForUpdate(trip.ride_id, client);
    if (!ride) throw new AppError('Ride not found', 404, 'RIDE_NOT_FOUND');
    if (!canTransition(ride.status, RIDE_STATUS.COMPLETED)) {
      throw new AppError(`Cannot complete ride in status ${ride.status}`, 409, 'INVALID_TRANSITION');
    }

    const distanceKm = haversineKm(
      Number(trip.start_lat ?? ride.pickup_lat),
      Number(trip.start_lng ?? ride.pickup_lng),
      Number(endLat),
      Number(endLng),
    );
    const durationSec = Math.max(
      1,
      Math.round((Date.now() - new Date(trip.started_at).getTime()) / 1000),
    );
    const fareAmount = calculateFare({ distanceKm, durationSec, tier: ride.tier });

    const updatedTrip = await tripRepo.endTrip(
      tripId,
      { endLat, endLng, distanceKm: distanceKm.toFixed(2), durationSec, fareAmount },
      client,
    );
    const completedRide = await rideRepo.setStatus(
      ride.id,
      RIDE_STATUS.COMPLETED,
      { completed_at: new Date() },
      client,
    );
    await driverRepo.updateStatus(trip.driver_id, DRIVER_STATUS.AVAILABLE, client);

    return { trip: updatedTrip, ride: completedRide, driverId: trip.driver_id };
  });

  await locationRepo.setStatus(result.driverId, DRIVER_STATUS.AVAILABLE);

  socketService.emit(SOCKET_EVENTS.TRIP_COMPLETED, {
    tripId: result.trip.id,
    rideId: result.ride.id,
    driverId: result.driverId,
    fareAmount: result.trip.fare_amount,
    currency: FARE.currency,
  });

  return result;
}

module.exports = { endTrip, calculateFare, FARE };
