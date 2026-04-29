'use strict';

jest.mock('../../src/config/db', () => ({
  withTransaction: jest.fn(async (fn) => fn({})),
  pool: { query: jest.fn() },
}));
jest.mock('../../src/repositories/driverRepository');
jest.mock('../../src/repositories/rideRepository');
jest.mock('../../src/repositories/locationRepository');

const matchingService   = require('../../src/services/matchingService');
const driverRepo        = require('../../src/repositories/driverRepository');
const rideRepo          = require('../../src/repositories/rideRepository');
const locationRepo      = require('../../src/repositories/locationRepository');
const { withTransaction } = require('../../src/config/db');

const makeRide = (overrides = {}) => ({
  id: 'ride-1',
  region: 'blr',
  pickup_lat: 12.97,
  pickup_lng: 77.59,
  ...overrides,
});

const makeDriver = (overrides = {}) => ({
  id: 'driver-1',
  status: 'AVAILABLE',
  name: 'Test Driver',
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('matchingService.matchRide', () => {
  it('returns matched:false when no nearby drivers are found in Redis', async () => {
    locationRepo.findNearby.mockResolvedValue([]);

    const result = await matchingService.matchRide(makeRide());

    expect(result.matched).toBe(false);
    expect(result.reason).toBe('NO_NEARBY');
    expect(locationRepo.findNearby).toHaveBeenCalledTimes(1);
  });

  it('returns matched ride and driver on a successful first candidate lock', async () => {
    const candidate = { id: 'driver-1', distanceKm: 1.2 };
    locationRepo.findNearby.mockResolvedValue([candidate]);

    const driver = makeDriver();
    const updatedRide = { ...makeRide(), status: 'MATCHED', driver_id: driver.id };

    driverRepo.findByIdForUpdate.mockResolvedValue(driver);
    rideRepo.assignDriver.mockResolvedValue(updatedRide);
    driverRepo.updateStatus.mockResolvedValue();
    locationRepo.setStatus.mockResolvedValue();

    withTransaction.mockImplementation(async (fn) =>
      fn({ query: jest.fn() }),
    );

    const result = await matchingService.matchRide(makeRide());

    expect(result.matched).toBe(true);
    expect(result.driver.id).toBe('driver-1');
    expect(result.ride.status).toBe('MATCHED');
  });

  it('skips a non-AVAILABLE candidate and returns matched:false if none succeed', async () => {
    const candidate = { id: 'driver-1', distanceKm: 0.5 };
    locationRepo.findNearby.mockResolvedValue([candidate]);

    const busyDriver = makeDriver({ status: 'ON_TRIP' });
    driverRepo.findByIdForUpdate.mockResolvedValue(busyDriver);

    withTransaction.mockImplementation(async (fn) => fn({}));

    const result = await matchingService.matchRide(makeRide());
    expect(result.matched).toBe(false);
    expect(result.reason).toBe('NO_AVAILABLE_DRIVER');
  });

  it('tries the next candidate when the first fails to assign', async () => {
    const c1 = { id: 'driver-1', distanceKm: 0.5 };
    const c2 = { id: 'driver-2', distanceKm: 1.5 };
    locationRepo.findNearby.mockResolvedValue([c1, c2]);

    const driver2 = makeDriver({ id: 'driver-2' });
    const updatedRide = { ...makeRide(), status: 'MATCHED', driver_id: 'driver-2' };

    let callCount = 0;
    withTransaction.mockImplementation(async (fn) => {
      callCount += 1;
      if (callCount === 1) {
        // First candidate: assignDriver returns null (ride was already claimed).
        driverRepo.findByIdForUpdate.mockResolvedValueOnce(makeDriver());
        rideRepo.assignDriver.mockResolvedValueOnce(null);
        return fn({});
      }
      // Second candidate: success.
      driverRepo.findByIdForUpdate.mockResolvedValueOnce(driver2);
      rideRepo.assignDriver.mockResolvedValueOnce(updatedRide);
      driverRepo.updateStatus.mockResolvedValue();
      return fn({});
    });

    locationRepo.setStatus.mockResolvedValue();

    const result = await matchingService.matchRide(makeRide());
    expect(result.matched).toBe(true);
    expect(result.driver.id).toBe('driver-2');
  });
});
