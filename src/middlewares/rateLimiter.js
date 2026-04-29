'use strict';

const rateLimit = require('express-rate-limit');

/**
 * Tiered rate limiters.
 *
 * - general: wide limit for all API routes (burst-friendly).
 * - location: slightly higher to allow 1-2/sec/driver heartbeats.
 * - payments: strict to prevent PSP spamming / abuse.
 */

function makeHandler(options) {
  return rateLimit({
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        code: 'RATE_LIMITED',
        message: 'Too many requests — please slow down.',
      });
    },
    ...options,
  });
}

const general = makeHandler({
  windowMs: 60_000,    // 1 minute window
  max: 300,            // 300 req / min per IP
  message: 'General rate limit exceeded.',
});

const location = makeHandler({
  windowMs: 60_000,
  max: 600,            // 10 req/sec ceiling per IP (covers multi-driver mobile gateways)
  message: 'Location update rate limit exceeded.',
});

const payments = makeHandler({
  windowMs: 60_000,
  max: 20,             // 20 payment attempts / min per IP
  message: 'Payment rate limit exceeded.',
});

module.exports = { general, location, payments };
