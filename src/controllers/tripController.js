'use strict';

const tripService = require('../services/tripService');
const { ok } = require('../utils/response');

async function endTrip(req, res) {
  const result = await tripService.endTrip(req.params.id, req.body);
  return ok(res, result);
}

async function pauseTrip(req, res) {
  const trip = await tripService.pauseTrip(req.params.id);
  return ok(res, trip);
}

async function resumeTrip(req, res) {
  const trip = await tripService.resumeTrip(req.params.id);
  return ok(res, trip);
}

async function getReceipt(req, res) {
  const receipt = await tripService.getReceipt(req.params.id);
  return ok(res, receipt);
}

module.exports = { endTrip, pauseTrip, resumeTrip, getReceipt };
