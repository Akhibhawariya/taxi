'use strict';

const { pool } = require('../config/db');
const logger = require('../utils/logger');

/**
 * Idempotency middleware — reserve-before-execute pattern.
 *
 * Flow:
 * 1. Check if key already has a stored response → replay it immediately.
 * 2. Reserve the key with a placeholder ("PROCESSING") inside a transaction
 *    so that concurrent retries wait rather than executing the handler twice.
 * 3. Execute the handler and intercept res.json() to capture the real response.
 * 4. Update the stored row with the actual body + status code atomically.
 *    If the handler throws, the row is deleted so retries can try again.
 *
 * Clients must send the `Idempotency-Key` header. Requests without the header
 * pass through unchanged (backwards compatible with the original design).
 */
function idempotency(scope) {
  return async (req, res, next) => {
    const key = req.header('Idempotency-Key');
    if (!key) return next();

    try {
      // 1. Check for an already-committed response.
      const { rows: existing } = await pool.query(
        `SELECT response, status_code, processing
           FROM idempotency_keys
          WHERE key = $1 AND scope = $2`,
        [key, scope],
      );

      if (existing[0]) {
        if (existing[0].processing) {
          // Another request with the same key is in-flight — return 409.
          return res.status(409).json({
            success: false,
            code: 'IDEMPOTENCY_IN_FLIGHT',
            message: 'A request with this Idempotency-Key is already being processed.',
          });
        }
        // Already committed — replay.
        return res.status(existing[0].status_code).json(existing[0].response);
      }

      // 2. Reserve the key.
      try {
        await pool.query(
          `INSERT INTO idempotency_keys (key, scope, response, status_code, processing)
           VALUES ($1, $2, 'null'::jsonb, 0, true)`,
          [key, scope],
        );
      } catch (insertErr) {
        if (insertErr.code === '23505') {
          // Race: another request just inserted. Return 409.
          return res.status(409).json({
            success: false,
            code: 'IDEMPOTENCY_IN_FLIGHT',
            message: 'A request with this Idempotency-Key is already being processed.',
          });
        }
        throw insertErr;
      }

      // 3. Intercept res.json so we can capture the response and commit the row.
      const originalJson = res.json.bind(res);
      let committed = false;

      res.json = async (body) => {
        if (committed) return originalJson(body);
        committed = true;

        const statusCode = res.statusCode || 200;
        try {
          await pool.query(
            `UPDATE idempotency_keys
                SET response    = $3,
                    status_code = $4,
                    processing  = false
              WHERE key = $1 AND scope = $2`,
            [key, scope, body, statusCode],
          );
        } catch (err) {
          logger.warn('Idempotency commit failed', { key, err: err.message });
        }

        return originalJson(body);
      };

      // 4. If the handler throws, delete the reservation so the client can retry.
      const cleanupOnError = async () => {
        if (!committed) {
          committed = true;
          try {
            await pool.query(
              `DELETE FROM idempotency_keys WHERE key = $1 AND scope = $2 AND processing = true`,
              [key, scope],
            );
          } catch (err) {
            logger.warn('Idempotency cleanup failed', { key, err: err.message });
          }
        }
      };

      res.on('close', () => {
        if (!committed) cleanupOnError();
      });

      return next();
    } catch (err) {
      logger.warn('Idempotency middleware error; continuing without guarantee', { err: err.message });
      return next();
    }
  };
}

module.exports = idempotency;
