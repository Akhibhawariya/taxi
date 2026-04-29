'use strict';

const express = require('express');
const Joi = require('joi');

const validate = require('../middlewares/validate');
const asyncHandler = require('../middlewares/asyncHandler');
const { location: locationLimiter } = require('../middlewares/rateLimiter');
const driverController = require('../controllers/driverController');
const ratingController = require('../controllers/ratingController');

const router = express.Router();

const idParamSchema = {
  params: Joi.object({ id: Joi.string().uuid().required() }),
};

const locationSchema = {
  params: Joi.object({ id: Joi.string().uuid().required() }),
  body: Joi.object({
    lat: Joi.number().min(-90).max(90).required(),
    lng: Joi.number().min(-180).max(180).required(),
  }),
};

const acceptSchema = {
  params: Joi.object({ id: Joi.string().uuid().required() }),
  body: Joi.object({ rideId: Joi.string().uuid().required() }),
};

router.get('/', asyncHandler(driverController.listDrivers));
router.get('/:id', validate(idParamSchema), asyncHandler(driverController.getDriver));
router.post(
  '/:id/location',
  locationLimiter,
  validate(locationSchema),
  asyncHandler(driverController.updateLocation),
);
router.post(
  '/:id/accept',
  validate(acceptSchema),
  asyncHandler(driverController.acceptRide),
);
router.get('/:id/ratings', validate(idParamSchema), asyncHandler(ratingController.getDriverRatings));

module.exports = router;
