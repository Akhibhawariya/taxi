'use strict';

const rideService = require('../services/rideService');
const { ok } = require('../utils/response');

async function createRide(req, res) {
  const ride = await rideService.createRide(req.body);
  return ok(res, ride, 201);
}

async function getRide(req, res) {
  const ride = await rideService.getRide(req.params.id);
  return ok(res, ride);
}

async function listRides(_req, res) {
  return ok(res, await rideService.listRides());
}

async function getActiveRideForRider(req, res) {
  return ok(res, await rideService.getActiveRideForRider(req.params.riderId));
}

async function cancelRide(req, res) {
  const ride = await rideService.cancelRide(req.params.id);
  return ok(res, ride);
}

async function declineRide(req, res) {
  const ride = await rideService.declineRide(req.params.id);
  return ok(res, ride);
}

module.exports = {
  createRide,
  getRide,
  listRides,
  getActiveRideForRider,
  cancelRide,
  declineRide,
};
