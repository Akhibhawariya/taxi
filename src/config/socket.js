'use strict';

const { Server } = require('socket.io');
const env = require('./env');
const socketService = require('../services/socketService');
const logger = require('../utils/logger');

function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.corsOrigin === '*' ? true : env.corsOrigin,
      methods: ['GET', 'POST'],
    },
  });

  io.on('connection', (socket) => {
    logger.info('Socket connected', { id: socket.id });

    socket.on('subscribe:ride', (rideId) => socket.join(`ride:${rideId}`));
    socket.on('subscribe:driver', (driverId) => socket.join(`driver:${driverId}`));

    socket.on('disconnect', () => {
      logger.info('Socket disconnected', { id: socket.id });
    });
  });

  socketService.setIo(io);
  return io;
}

module.exports = { initSocket };
