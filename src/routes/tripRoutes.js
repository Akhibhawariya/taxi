'use strict';

const express = require('express');
const Joi = require('joi');

const validate = require('../middlewares/validate');
const asyncHandler = require('../middlewares/asyncHandler');
const tripController = require('../controllers/tripController');

const router = express.Router();

const idParamSchema = {
  params: Joi.object({ id: Joi.string().uuid().required() }),
};

const endSchema = {
  params: Joi.object({ id: Joi.string().uuid().required() }),
  body: Joi.object({
    endLat: Joi.number().min(-90).max(90).required(),
    endLng: Joi.number().min(-180).max(180).required(),
  }),
};

router.post('/:id/end',    validate(endSchema),    asyncHandler(tripController.endTrip));
router.post('/:id/pause',  validate(idParamSchema), asyncHandler(tripController.pauseTrip));
router.post('/:id/resume', validate(idParamSchema), asyncHandler(tripController.resumeTrip));
router.get('/:id/receipt', validate(idParamSchema), asyncHandler(tripController.getReceipt));

module.exports = router;
