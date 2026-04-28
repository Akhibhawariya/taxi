'use strict';

// Tiny structured logger. Real deployment would swap in pino/winston;
// keeping it dependency-free keeps the repo lean.
function fmt(level, msg, meta) {
  const base = {
    ts: new Date().toISOString(),
    level,
    msg,
  };
  if (meta && typeof meta === 'object') Object.assign(base, { meta });
  return JSON.stringify(base);
}

const logger = {
  info: (msg, meta) => console.log(fmt('info', msg, meta)),
  warn: (msg, meta) => console.warn(fmt('warn', msg, meta)),
  error: (msg, meta) => {
    if (meta instanceof Error) {
      console.error(fmt('error', msg, { message: meta.message, stack: meta.stack }));
    } else {
      console.error(fmt('error', msg, meta));
    }
  },
};

module.exports = logger;
