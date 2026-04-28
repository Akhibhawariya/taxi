'use strict';

const tripService = require('../services/tripService');
const { ok } = require('../utils/response');

async function endTrip(req, res) {
  const result = await tripService.endTrip(req.params.id, req.body);
  return ok(res, result);
}

module.exports = { endTrip };
