'use strict';

const ratingService = require('../services/ratingService');
const { ok } = require('../utils/response');

async function rateRide(req, res) {
  const result = await ratingService.rateRide({ rideId: req.params.id, ...req.body });
  return ok(res, result, 201);
}

async function getDriverRatings(req, res) {
  const ratings = await ratingService.getDriverRatings(req.params.id);
  return ok(res, ratings);
}

module.exports = { rateRide, getDriverRatings };
