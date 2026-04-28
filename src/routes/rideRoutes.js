'use strict';

const express = require('express');
const Joi = require('joi');

const validate = require('../middlewares/validate');
const idempotency = require('../middlewares/idempotency');
const asyncHandler = require('../middlewares/asyncHandler');
const rideController = require('../controllers/rideController');

const router = express.Router();

const createRideSchema = {
  body: Joi.object({
    riderId: Joi.string().uuid().required(),
    pickupAddress: Joi.string().min(2).max(255).required(),
    pickupLat: Joi.number().min(-90).max(90).required(),
    pickupLng: Joi.number().min(-180).max(180).required(),
    destinationAddress: Joi.string().min(2).max(255).required(),
    destinationLat: Joi.number().min(-90).max(90).required(),
    destinationLng: Joi.number().min(-180).max(180).required(),
    tier: Joi.string().valid('STANDARD', 'PREMIUM', 'XL').default('STANDARD'),
    paymentMethod: Joi.string().valid('CASH', 'CARD', 'WALLET', 'UPI').default('CASH'),
    region: Joi.string().max(40).optional(),
  }),
};

const idParamSchema = {
  params: Joi.object({ id: Joi.string().uuid().required() }),
};

router.post(
  '/',
  idempotency('rides.create'),
  validate(createRideSchema),
  asyncHandler(rideController.createRide),
);

router.get('/', asyncHandler(rideController.listRides));
router.get('/:id', validate(idParamSchema), asyncHandler(rideController.getRide));
router.post('/:id/cancel', validate(idParamSchema), asyncHandler(rideController.cancelRide));

module.exports = router;
