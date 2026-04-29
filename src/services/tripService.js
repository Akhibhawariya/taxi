'use strict';

const { withTransaction } = require('../config/db');
const tripRepo = require('../repositories/tripRepository');
const rideRepo = require('../repositories/rideRepository');
const driverRepo = require('../repositories/driverRepository');
const locationRepo = require('../repositories/locationRepository');
const socketService = require('./socketService');
const surgeService = require('./surgeService');
const AppError = require('../utils/AppError');
const { RIDE_STATUS, canTransition } = require('../constants/rideStatus');
const { DRIVER_STATUS } = require('../constants/driverStatus');
const { SOCKET_EVENTS } = require('../constants/socketEvents');
const { haversineKm } = require('../utils/distance');

// Base fare constants. Dynamic surge multiplier is fetched from surgeService.
// Tier multipliers stack on top of the dynamic surge so premium tiers always
// command a higher fare regardless of supply/demand conditions.
const FARE = {
  base: 40,
  perKm: 12,
  perMin: 1.5,
  tierMultiplier: { STANDARD: 1.0, PREMIUM: 1.4, XL: 1.6 },
  currency: 'INR',
};

/**
 * Calculate fare given distance, duration, tier, and a pre-fetched surge multiplier.
 * Keeping surgeMultiplier as an explicit param makes this function pure and easy to test.
 */
function calculateFare({ distanceKm, durationSec, tier, surgeMultiplier = 1.0 }) {
  const minutes = (durationSec || 0) / 60;
  const tier_mult = FARE.tierMultiplier[tier] || 1.0;
  const raw = FARE.base + distanceKm * FARE.perKm + minutes * FARE.perMin;
  return Math.round(raw * tier_mult * surgeMultiplier * 100) / 100;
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

    // Fetch current surge multiplier for the ride's region. Any error here
    // must not block the trip-end — fall back to 1.0x gracefully.
    let surgeMultiplier = 1.0;
    try {
      surgeMultiplier = await surgeService.getSurgeMultiplier(ride.region);
    } catch (err) {
      // non-fatal
    }

    const fareAmount = calculateFare({ distanceKm, durationSec, tier: ride.tier, surgeMultiplier });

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

    return { trip: updatedTrip, ride: completedRide, driverId: trip.driver_id, surgeMultiplier };
  });

  await locationRepo.setStatus(result.driverId, DRIVER_STATUS.AVAILABLE);

  socketService.emit(SOCKET_EVENTS.TRIP_COMPLETED, {
    tripId: result.trip.id,
    rideId: result.ride.id,
    driverId: result.driverId,
    fareAmount: result.trip.fare_amount,
    currency: FARE.currency,
    surgeMultiplier: result.surgeMultiplier,
  });

  return result;
}

async function pauseTrip(tripId) {
  const trip = await tripRepo.findById(tripId);
  if (!trip) throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');
  if (trip.status !== 'STARTED') {
    throw new AppError(`Cannot pause trip in status ${trip.status}`, 409, 'INVALID_TRANSITION');
  }

  const paused = await tripRepo.pauseTrip(tripId);
  if (!paused) throw new AppError('Pause failed — trip may have changed status', 409, 'CONFLICT');

  socketService.emit('trip_paused', { tripId, rideId: trip.ride_id, driverId: trip.driver_id });
  return paused;
}

async function resumeTrip(tripId) {
  const trip = await tripRepo.findById(tripId);
  if (!trip) throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');
  if (trip.status !== 'PAUSED') {
    throw new AppError(`Cannot resume trip in status ${trip.status}`, 409, 'INVALID_TRANSITION');
  }

  const resumed = await tripRepo.resumeTrip(tripId);
  if (!resumed) throw new AppError('Resume failed — trip may have changed status', 409, 'CONFLICT');

  socketService.emit('trip_resumed', { tripId, rideId: trip.ride_id, driverId: trip.driver_id });
  return resumed;
}

async function getReceipt(tripId) {
  const receipt = await tripRepo.findReceiptByTripId(tripId);
  if (!receipt) throw new AppError('Trip not found', 404, 'TRIP_NOT_FOUND');
  if (receipt.trip_status !== 'COMPLETED') {
    throw new AppError('Receipt is only available for COMPLETED trips', 409, 'TRIP_NOT_COMPLETED');
  }
  return receipt;
}

module.exports = { endTrip, pauseTrip, resumeTrip, getReceipt, calculateFare, FARE };
