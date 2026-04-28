'use strict';

const paymentService = require('../services/paymentService');
const { ok } = require('../utils/response');

async function createPayment(req, res) {
  const idempotencyKey = req.header('Idempotency-Key') || req.body.idempotencyKey;
  const payment = await paymentService.triggerPayment({
    rideId: req.body.rideId,
    idempotencyKey,
  });
  return ok(res, payment, 201);
}

async function listForRide(req, res) {
  return ok(res, await paymentService.listForRide(req.params.rideId));
}

module.exports = { createPayment, listForRide };
