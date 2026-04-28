'use strict';

const Redis = require('ioredis');
const env = require('./env');
const logger = require('../utils/logger');

const redis = new Redis(env.redisUrl, {
  lazyConnect: false,
  maxRetriesPerRequest: 2,
});

redis.on('error', (err) => {
  logger.error('Redis error', err);
});

redis.on('connect', () => {
  logger.info('Redis connected');
});

module.exports = redis;
