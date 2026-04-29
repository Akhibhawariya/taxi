'use strict';

// Load .env before New Relic reads NEW_RELIC_* (env.js runs too late otherwise).
require('dotenv').config();

// New Relic APM agent — must load early. If license key is missing, agent is skipped.
if (process.env.NEW_RELIC_LICENSE_KEY && process.env.NEW_RELIC_LICENSE_KEY !== 'YOUR_LICENSE_KEY_HERE') {
  require('newrelic');
}

const http = require('http');

const env = require('./config/env');
const createApp = require('./app');
const { initSocket } = require('./config/socket');
const logger = require('./utils/logger');
const assignmentTimeout = require('./jobs/assignmentTimeout');
const startupCleanup = require('./jobs/startupCleanup');

const app = createApp();
const httpServer = http.createServer(app);

initSocket(httpServer);

// Recover from any inconsistent state left over from a previous process before
// we start serving requests, then start the periodic timeout job.
startupCleanup.run().finally(() => assignmentTimeout.start());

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
