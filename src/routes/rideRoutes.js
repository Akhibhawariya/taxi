'use strict';

const express = require('express');
const Joi = require('joi');

const validate = require('../middlewares/validate');
const idempotency = require('../middlewares/idempotency');
const asyncHandler = require('../middlewares/asyncHandler');
const rideController = require('../controllers/rideController');
const ratingController = require('../controllers/ratingController');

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

const riderActiveSchema = {
  params: Joi.object({ riderId: Joi.string().uuid().required() }),
};
router.get(
  '/active/:riderId',
  validate(riderActiveSchema),
  asyncHandler(rideController.getActiveRideForRider),
);

router.get('/:id', validate(idParamSchema), asyncHandler(rideController.getRide));
router.post('/:id/cancel',  validate(idParamSchema), asyncHandler(rideController.cancelRide));
router.post('/:id/decline', validate(idParamSchema), asyncHandler(rideController.declineRide));

const rateSchema = {
  params: Joi.object({ id: Joi.string().uuid().required() }),
  body: Joi.object({
    riderId: Joi.string().uuid().required(),
    rating:  Joi.number().integer().min(1).max(5).required(),
    comment: Joi.string().max(500).optional(),
  }),
};

router.post('/:id/rate', validate(rateSchema), asyncHandler(ratingController.rateRide));

module.exports = router;
