'use strict';

const express = require('express');
const Joi = require('joi');

const validate = require('../middlewares/validate');
const asyncHandler = require('../middlewares/asyncHandler');
const surgeController = require('../controllers/surgeController');

const router = express.Router();

router.get(
  '/:region',
  validate({ params: Joi.object({ region: Joi.string().alphanum().max(40).required() }) }),
  asyncHandler(surgeController.getSurge),
);

module.exports = router;
