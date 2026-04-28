'use strict';

const driverRepo = require('../repositories/driverRepository');
const locationRepo = require('../repositories/locationRepository');
const socketService = require('./socketService');
const { DRIVER_STATUS } = require('../constants/driverStatus');
const { SOCKET_EVENTS } = require('../constants/socketEvents');
const AppError = require('../utils/AppError');

async function listDrivers() {
  return driverRepo.listAll();
}

async function getDriver(id) {
  const driver = await driverRepo.findById(id);
  if (!driver) throw new AppError('Driver not found', 404, 'DRIVER_NOT_FOUND');
  return driver;
}

/**
 * Update driver location.
 * - Writes Redis GEO index (matching path).
 * - Writes Postgres last-known location (durable + audit).
 * - Marks driver as AVAILABLE on first ping after going online if currently OFFLINE.
 *
 * High frequency (1-2/sec/driver): keep this fast and avoid heavy work here.
 */
async function updateLocation(driverId, lat, lng) {
  const driver = await driverRepo.findById(driverId);
  if (!driver) throw new AppError('Driver not found', 404, 'DRIVER_NOT_FOUND');

  // If driver was offline, transition to AVAILABLE on first heartbeat.
  if (driver.status === DRIVER_STATUS.OFFLINE) {
    await driverRepo.updateStatus(driverId, DRIVER_STATUS.AVAILABLE);
    await locationRepo.setStatus(driverId, DRIVER_STATUS.AVAILABLE);
    socketService.emit(SOCKET_EVENTS.DRIVER_STATUS_UPDATED, {
      driverId,
      status: DRIVER_STATUS.AVAILABLE,
    });
  }

  await Promise.all([
    locationRepo.upsertLocation(driverId, driver.region, lat, lng),
    driverRepo.updateLocation(driverId, lat, lng),
  ]);

  socketService.emit(SOCKET_EVENTS.DRIVER_LOCATION_UPDATED, {
    driverId,
    lat,
    lng,
    status: driver.status === DRIVER_STATUS.OFFLINE ? DRIVER_STATUS.AVAILABLE : driver.status,
    region: driver.region,
  });

  return { driverId, lat, lng };
}

module.exports = { listDrivers, getDriver, updateLocation };
