'use strict';

const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const helmet = require('helmet');

const env = require('./config/env');
const routes = require('./routes');
const { notFoundHandler, errorHandler } = require('./middlewares/errorHandler');
const { general } = require('./middlewares/rateLimiter');

function createApp() {
  const app = express();

  // Security headers (XSS, CSP, clickjacking, MIME sniffing, etc.)
  app.use(helmet());

  app.use(cors({ origin: env.corsOrigin === '*' ? true : env.corsOrigin, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  if (env.nodeEnv !== 'test') app.use(morgan('dev'));

  // General rate limit applied to every /v1 route; stricter limits are applied
  // per-route in the router files (location, payments).
  app.use('/v1', general);

  app.get('/health', (_req, res) =>
    res.json({ status: 'ok', region: env.region, ts: new Date().toISOString() }),
  );

  app.use('/v1', routes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
