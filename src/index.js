'use strict';

const http = require('http');

const env = require('./config/env');
const createApp = require('./app');
const { initSocket } = require('./config/socket');
const logger = require('./utils/logger');

const app = createApp();
const httpServer = http.createServer(app);

initSocket(httpServer);

httpServer.listen(env.port, () => {
  logger.info('Ride-hailing API listening', { port: env.port, region: env.region });
});

function shutdown(signal) {
  logger.info('Shutting down', { signal });
  httpServer.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
