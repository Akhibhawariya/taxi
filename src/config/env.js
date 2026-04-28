'use strict';

require('dotenv').config();

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '4000', 10),
  region: process.env.REGION || 'default',

  databaseUrl:
    process.env.DATABASE_URL ||
    'postgres://postgres:postgres@localhost:5432/ride_hailing',

  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',

  corsOrigin: process.env.CORS_ORIGIN || '*',

  matching: {
    radiusKm: parseFloat(process.env.MATCH_RADIUS_KM || '5'),
    maxCandidates: parseInt(process.env.MATCH_MAX_CANDIDATES || '10', 10),
    assignmentTimeoutSec: parseInt(
      process.env.ASSIGNMENT_TIMEOUT_SEC || '20',
      10,
    ),
  },
};

module.exports = env;
