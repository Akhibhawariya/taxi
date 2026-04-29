'use strict';

const redis = require('../config/redis');

/**
 * Redis-backed driver location index. This is the *fast* path used during
 * matching. Postgres still stores the durable last-known location.
 *
 * Keys:
 *   geo:drivers:<region>      -> Redis GEO set of driver_id -> (lng, lat)
 *   driver:status:<driverId>  -> string, current status (AVAILABLE/ASSIGNED/...)
 */
function geoKey(region) {
  return `geo:drivers:${region}`;
}

function statusKey(driverId) {
  return `driver:status:${driverId}`;
}

async function upsertLocation(driverId, region, lat, lng) {
  await redis.geoadd(geoKey(region), lng, lat, driverId);
}

async function setStatus(driverId, status) {
  await redis.set(statusKey(driverId), status, 'EX', 300);
}

async function getStatus(driverId) {
  return redis.get(statusKey(driverId));
}

async function removeFromIndex(driverId, region) {
  await redis.zrem(geoKey(region), driverId);
}

// Mark a driver as recently declined so matching skips them for TTL seconds.
function declineCooldownKey(driverId) {
  return `driver:decline_cooldown:${driverId}`;
}

async function setDeclineCooldown(driverId, ttlSec = 60) {
  await redis.set(declineCooldownKey(driverId), '1', 'EX', ttlSec);
}

async function isOnDeclineCooldown(driverId) {
  const v = await redis.get(declineCooldownKey(driverId));
  return v !== null;
}

/**
 * Find nearest drivers within radius. We pull more than we need, then filter
 * by AVAILABLE status. Returns [{ id, distanceKm, lng, lat }] sorted by distance.
 */
async function findNearby(region, lat, lng, radiusKm, count) {
  const raw = await redis.georadius(
    geoKey(region),
    lng,
    lat,
    radiusKm,
    'km',
    'WITHCOORD',
    'WITHDIST',
    'COUNT',
    count,
    'ASC',
  );

  return raw.map(([id, distance, [driverLng, driverLat]]) => ({
    id,
    distanceKm: parseFloat(distance),
    lng: parseFloat(driverLng),
    lat: parseFloat(driverLat),
  }));
}

module.exports = {
  upsertLocation,
  setStatus,
  getStatus,
  removeFromIndex,
  findNearby,
  setDeclineCooldown,
  isOnDeclineCooldown,
};
