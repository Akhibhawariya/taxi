'use strict';

const { pool } = require('../config/db');
const logger = require('../utils/logger');

/**
 * Idempotency middleware.
 *
 * Clients send `Idempotency-Key`. If we have already served that key for the
 * given scope, we replay the stored response instead of running the handler
 * again. Otherwise we let the request through and record the response on the
 * way out via res.json() interception.
 */
function idempotency(scope) {
  return async (req, res, next) => {
    const key = req.header('Idempotency-Key');
    if (!key) return next();

    try {
      const { rows } = await pool.query(
        `SELECT response, status_code FROM idempotency_keys
          WHERE key = $1 AND scope = $2`,
        [key, scope],
      );
      if (rows[0]) {
        return res.status(rows[0].status_code).json(rows[0].response);
      }
    } catch (err) {
      logger.warn('Idempotency lookup failed; continuing', { err: err.message });
    }

    const originalJson = res.json.bind(res);
    res.json = (body) => {
      const statusCode = res.statusCode || 200;
      // Fire-and-forget store. Failures here must not break the response.
      pool
        .query(
          `INSERT INTO idempotency_keys (key, scope, response, status_code)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (key) DO NOTHING`,
          [key, scope, body, statusCode],
        )
        .catch((err) => logger.warn('Idempotency store failed', { err: err.message }));
      return originalJson(body);
    };

    return next();
  };
}

module.exports = idempotency;
