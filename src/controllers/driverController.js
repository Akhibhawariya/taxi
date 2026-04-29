'use strict';

const driverService = require('../services/driverService');
const rideService = require('../services/rideService');
const { ok } = require('../utils/response');

async function listDrivers(_req, res) {
  return ok(res, await driverService.listDrivers());
}

async function getDriver(req, res) {
  return ok(res, await driverService.getDriver(req.params.id));
}

async function updateLocation(req, res) {
  const { id } = req.params;
  const { lat, lng } = req.body;
  return ok(res, await driverService.updateLocation(id, lat, lng));
}

async function acceptRide(req, res) {
  const { id: driverId } = req.params;
  const { rideId } = req.body;
  const result = await rideService.acceptRide(driverId, rideId);
  return ok(res, { ride: result.ride, trip: result.trip });
}

module.exports = { listDrivers, getDriver, updateLocation, acceptRide };
