'use strict';

jest.mock('../../src/config/db', () => ({
  withTransaction: jest.fn(async (fn) => fn({})),
  pool: { query: jest.fn() },
}));
jest.mock('../../src/repositories/rideRepository');
jest.mock('../../src/repositories/ratingRepository');

const ratingService = require('../../src/services/ratingService');
const rideRepo      = require('../../src/repositories/rideRepository');
const ratingRepo    = require('../../src/repositories/ratingRepository');

const COMPLETED_RIDE = {
  id: 'ride-1',
  status: 'COMPLETED',
  rider_id: 'rider-1',
  driver_id: 'driver-1',
};

beforeEach(() => jest.clearAllMocks());

describe('ratingService.rateRide', () => {
  it('throws 404 when ride not found', async () => {
    rideRepo.findById.mockResolvedValue(null);
    await expect(
      ratingService.rateRide({ rideId: 'ride-1', riderId: 'rider-1', rating: 5 }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('throws 409 when ride is not COMPLETED', async () => {
    rideRepo.findById.mockResolvedValue({ ...COMPLETED_RIDE, status: 'STARTED' });
    await expect(
      ratingService.rateRide({ rideId: 'ride-1', riderId: 'rider-1', rating: 4 }),
    ).rejects.toMatchObject({ code: 'RIDE_NOT_COMPLETED' });
  });

  it('throws 403 when riderId does not match the ride', async () => {
    rideRepo.findById.mockResolvedValue(COMPLETED_RIDE);
    ratingRepo.findByRide.mockResolvedValue(null);
    await expect(
      ratingService.rateRide({ rideId: 'ride-1', riderId: 'wrong-rider', rating: 3 }),
    ).rejects.toMatchObject({ code: 'NOT_YOUR_RIDE' });
  });

  it('throws 409 when the ride is already rated', async () => {
    rideRepo.findById.mockResolvedValue(COMPLETED_RIDE);
    ratingRepo.findByRide.mockResolvedValue({ id: 'rating-1', rating: 4 });
    await expect(
      ratingService.rateRide({ rideId: 'ride-1', riderId: 'rider-1', rating: 5 }),
    ).rejects.toMatchObject({ code: 'ALREADY_RATED' });
  });

  it('creates rating and refreshes driver average on success', async () => {
    rideRepo.findById.mockResolvedValue(COMPLETED_RIDE);
    ratingRepo.findByRide.mockResolvedValue(null);
    const ratingRow = { id: 'r-1', ride_id: 'ride-1', driver_id: 'driver-1', rating: 5 };
    ratingRepo.create.mockResolvedValue(ratingRow);
    ratingRepo.refreshDriverAverage.mockResolvedValue({ rating_avg: 4.8, rating_count: 10 });

    const result = await ratingService.rateRide({
      rideId: 'ride-1',
      riderId: 'rider-1',
      rating: 5,
      comment: 'Great ride!',
    });

    expect(result.rating.id).toBe('r-1');
    expect(result.driver.rating_avg).toBe(4.8);
  });
});
