import { io } from 'socket.io-client';

export const socket = io('/', {
  autoConnect: true,
  transports: ['websocket', 'polling'],
});

export const SOCKET_EVENTS = [
  'ride_created',
  'driver_matched',
  'ride_accepted',
  'trip_started',
  'trip_completed',
  'payment_updated',
  'driver_location_updated',
  'driver_status_updated',
];
