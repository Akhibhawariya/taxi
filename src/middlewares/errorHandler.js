'use strict';

const AppError = require('../utils/AppError');
const logger = require('../utils/logger');
const { fail } = require('../utils/response');

// 404 for unmatched routes.
function notFoundHandler(req, res) {
  return fail(res, 404, 'NOT_FOUND', `Route ${req.method} ${req.path} not found`);
}

// Centralized error handler. Keeps controllers free of try/catch noise.
function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return fail(res, err.statusCode, err.code, err.message, err.details);
  }

  if (err && err.isJoi) {
    return fail(res, 400, 'VALIDATION_ERROR', 'Invalid request', err.details);
  }

  logger.error('Unhandled error', err);
  return fail(res, 500, 'INTERNAL_ERROR', 'Something went wrong');
}

module.exports = { notFoundHandler, errorHandler };
