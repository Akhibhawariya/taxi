'use strict';

const express = require('express');
const Joi = require('joi');

const validate = require('../middlewares/validate');
const idempotency = require('../middlewares/idempotency');
const asyncHandler = require('../middlewares/asyncHandler');
const { payments: paymentsLimiter } = require('../middlewares/rateLimiter');
const paymentController = require('../controllers/paymentController');

const router = express.Router();

const createSchema = {
  body: Joi.object({
    rideId: Joi.string().uuid().required(),
    idempotencyKey: Joi.string().max(120).optional(),
  }),
};

router.post(
  '/',
  paymentsLimiter,
  idempotency('payments.create'),
  validate(createSchema),
  asyncHandler(paymentController.createPayment),
);

router.get(
  '/ride/:rideId',
  validate({ params: Joi.object({ rideId: Joi.string().uuid().required() }) }),
  asyncHandler(paymentController.listForRide),
);

module.exports = router;
