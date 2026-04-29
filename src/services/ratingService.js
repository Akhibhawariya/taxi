'use strict';

const { withTransaction } = require('../config/db');
const rideRepo = require('../repositories/rideRepository');
const ratingRepo = require('../repositories/ratingRepository');
const AppError = require('../utils/AppError');

/**
 * Bonus feature: Driver ratings.
 *
 * Rules:
 * - Only COMPLETED rides can be rated.
 * - One rating per ride (enforced at DB level by UNIQUE on ride_id).
 * - Rider ID from the request body must match the ride's rider_id to prevent
 *   anyone from rating a driver they didn't ride with.
 * - Driver average is recomputed atomically in the same transaction.
 */
async function rateRide({ rideId, riderId, rating, comment }) {
  const ride = await rideRepo.findById(rideId);
  if (!ride) throw new AppError('Ride not found', 404, 'RIDE_NOT_FOUND');

  if (ride.status !== 'COMPLETED') {
    throw new AppError('Can only rate a COMPLETED ride', 409, 'RIDE_NOT_COMPLETED');
  }

  if (ride.rider_id !== riderId) {
    throw new AppError('You were not the rider on this ride', 403, 'NOT_YOUR_RIDE');
  }

  if (!ride.driver_id) {
    throw new AppError('Ride has no assigned driver to rate', 409, 'NO_DRIVER');
  }

  const existing = await ratingRepo.findByRide(rideId);
  if (existing) {
    throw new AppError('This ride has already been rated', 409, 'ALREADY_RATED');
  }

  const result = await withTransaction(async (client) => {
    const ratingRow = await ratingRepo.create(
      { rideId, driverId: ride.driver_id, riderId, rating, comment },
      client,
    );
    const driverStats = await ratingRepo.refreshDriverAverage(ride.driver_id, client);
    return { rating: ratingRow, driver: driverStats };
  });

  return result;
}

async function getDriverRatings(driverId) {
  return ratingRepo.findByDriver(driverId);
}

module.exports = { rateRide, getDriverRatings };
