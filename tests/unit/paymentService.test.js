'use strict';

jest.mock('../../src/repositories/rideRepository');
jest.mock('../../src/repositories/tripRepository');
jest.mock('../../src/repositories/paymentRepository');
jest.mock('../../src/services/socketService', () => ({ emit: jest.fn() }));

const paymentService = require('../../src/services/paymentService');
const rideRepo       = require('../../src/repositories/rideRepository');
const tripRepo       = require('../../src/repositories/tripRepository');
const paymentRepo    = require('../../src/repositories/paymentRepository');

const COMPLETED_RIDE = {
  id: 'ride-1',
  status: 'COMPLETED',
  rider_id: 'rider-1',
  payment_method: 'CARD',
};

const TRIP_WITH_FARE = {
  id: 'trip-1',
  fare_amount: 120.5,
  currency: 'INR',
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe('paymentService.triggerPayment', () => {
  it('throws 404 when the ride is not found', async () => {
    rideRepo.findById.mockResolvedValue(null);

    await expect(
      paymentService.triggerPayment({ rideId: 'ride-1' }),
    ).rejects.toMatchObject({ statusCode: 404, code: 'RIDE_NOT_FOUND' });
  });

  it('throws 409 when the ride is not COMPLETED', async () => {
    rideRepo.findById.mockResolvedValue({ ...COMPLETED_RIDE, status: 'STARTED' });

    await expect(
      paymentService.triggerPayment({ rideId: 'ride-1' }),
    ).rejects.toMatchObject({ code: 'INVALID_RIDE_STATE' });
  });

  it('throws 409 when the trip has no fare yet', async () => {
    rideRepo.findById.mockResolvedValue(COMPLETED_RIDE);
    tripRepo.findByRideId.mockResolvedValue({ id: 'trip-1', fare_amount: null });

    await expect(
      paymentService.triggerPayment({ rideId: 'ride-1' }),
    ).rejects.toMatchObject({ code: 'FARE_NOT_READY' });
  });

  it('returns the existing SUCCESS payment idempotently (no second PSP call)', async () => {
    rideRepo.findById.mockResolvedValue(COMPLETED_RIDE);
    tripRepo.findByRideId.mockResolvedValue(TRIP_WITH_FARE);
    const successPayment = { id: 'pmt-1', status: 'SUCCESS', amount: 120.5, currency: 'INR' };
    paymentRepo.create.mockResolvedValue(successPayment);

    const result = await paymentService.triggerPayment({ rideId: 'ride-1', idempotencyKey: 'key-1' });

    expect(result.status).toBe('SUCCESS');
    expect(paymentRepo.setStatus).not.toHaveBeenCalled();
  });

  it('calls PSP and stores result on a fresh PENDING payment', async () => {
    rideRepo.findById.mockResolvedValue(COMPLETED_RIDE);
    tripRepo.findByRideId.mockResolvedValue(TRIP_WITH_FARE);
    paymentRepo.create.mockResolvedValue({ id: 'pmt-1', status: 'PENDING', amount: 120.5, currency: 'INR' });
    paymentRepo.setStatus.mockResolvedValue({ id: 'pmt-1', status: 'SUCCESS', amount: 120.5, currency: 'INR' });

    const result = await paymentService.triggerPayment({ rideId: 'ride-1' });

    expect(paymentRepo.setStatus).toHaveBeenCalledTimes(1);
    expect(['SUCCESS', 'FAILED']).toContain(result.status);
  });
});
