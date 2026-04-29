'use strict';

const SOCKET_EVENTS = Object.freeze({
  // server -> clients
  RIDE_CREATED: 'ride_created',
  DRIVER_MATCHED: 'driver_matched',
  RIDE_ACCEPTED: 'ride_accepted',
  RIDE_CANCELLED: 'ride_cancelled',
  TRIP_STARTED: 'trip_started',
  TRIP_COMPLETED: 'trip_completed',
  PAYMENT_UPDATED: 'payment_updated',
  DRIVER_LOCATION_UPDATED: 'driver_location_updated',
  DRIVER_STATUS_UPDATED: 'driver_status_updated',
});

module.exports = { SOCKET_EVENTS };
