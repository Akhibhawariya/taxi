'use strict';

const paymentRepo = require('../repositories/paymentRepository');
const rideRepo = require('../repositories/rideRepository');
const tripRepo = require('../repositories/tripRepository');
const socketService = require('./socketService');
const AppError = require('../utils/AppError');
const { PAYMENT_STATUS } = require('../constants/paymentStatus');
const { SOCKET_EVENTS } = require('../constants/socketEvents');

/**
 * Mock external PSP. In production this would be Stripe/Razorpay/etc.
 * We keep it deterministic-but-realistic with a small failure rate.
 */
async function callExternalPSP(payment) {
  return new Promise((resolve) => {
    setTimeout(() => {
      const success = Math.random() > 0.05; // 95% success
      resolve({
        success,
        providerRef: `psp_${Date.now()}_${Math.floor(Math.random() * 1e6)}`,
      });
    }, 50);
  });
}

async function triggerPayment({ rideId, idempotencyKey }) {
  const ride = await rideRepo.findById(rideId);
  if (!ride) throw new AppError('Ride not found', 404, 'RIDE_NOT_FOUND');
  if (ride.status !== 'COMPLETED') {
    throw new AppError(
      `Payment can only be triggered for COMPLETED rides (got ${ride.status})`,
      409,
      'INVALID_RIDE_STATE',
    );
  }

  const trip = await tripRepo.findByRideId(rideId);
  if (!trip || !trip.fare_amount) {
    throw new AppError('Fare not available yet', 409, 'FARE_NOT_READY');
  }

  const payment = await paymentRepo.create({
    rideId,
    tripId: trip.id,
    amount: trip.fare_amount,
    currency: trip.currency,
    method: ride.payment_method,
    idempotencyKey,
  });

  // Existing successful payment — return as-is (idempotent behavior).
  if (payment.status === PAYMENT_STATUS.SUCCESS) {
    return payment;
  }

  const pspResult = await callExternalPSP(payment);
  const updated = await paymentRepo.setStatus(
    payment.id,
    pspResult.success ? PAYMENT_STATUS.SUCCESS : PAYMENT_STATUS.FAILED,
    pspResult.providerRef,
  );

  socketService.emit(SOCKET_EVENTS.PAYMENT_UPDATED, {
    paymentId: updated.id,
    rideId,
    status: updated.status,
    amount: updated.amount,
    currency: updated.currency,
  });

  return updated;
}

async function listForRide(rideId) {
  return paymentRepo.findByRide(rideId);
}

module.exports = { triggerPayment, listForRide };
