'use strict';

/**
 * New Relic APM configuration.
 *
 * All values here can be overridden with environment variables.
 * In production, set NEW_RELIC_LICENSE_KEY and NEW_RELIC_APP_NAME as env vars
 * and do NOT commit the real license key to source control.
 *
 * Sign up at https://newrelic.com (100 GB free ingest for new accounts).
 */
exports.config = {
  app_name: [process.env.NEW_RELIC_APP_NAME || 'ride-hailing-api'],

  license_key: process.env.NEW_RELIC_LICENSE_KEY || 'YOUR_LICENSE_KEY_HERE',

  logging: {
    level: process.env.NEW_RELIC_LOG_LEVEL || 'info',
    filepath: process.env.NEW_RELIC_LOG_FILEPATH || 'stdout',
  },

  allow_all_headers: true,

  attributes: {
    exclude: [
      'request.headers.cookie',
      'request.headers.authorization',
      'request.headers.proxyAuthorization',
      'request.headers.setCookie*',
      'request.headers.x*',
      'response.headers.cookie',
      'response.headers.contentType',
      'response.headers.contentLength',
      'response.headers.location',
      'response.headers.x*',
    ],
  },

  transaction_tracer: {
    enabled: true,
    transaction_threshold: 'apdex_f',
    record_sql: 'obfuscated',
    explain_threshold: 500,
  },

  slow_sql: {
    enabled: true,
    max_samples: 10,
  },

  error_collector: {
    enabled: true,
    ignore_status_codes: [404],
  },

  distributed_tracing: {
    enabled: true,
  },
};
