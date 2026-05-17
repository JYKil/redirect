'use strict';

const { config } = require('./config');

function defaultKeyGenerator(req) {
  return req.ip
    || (req.socket && req.socket.remoteAddress)
    || (req.connection && req.connection.remoteAddress)
    || 'unknown';
}

function createRateLimitMiddleware(options = {}) {
  const windowMs = options.windowMs || config.rateLimitWindowMs;
  const max = options.max || config.rateLimitMax;
  const keyGenerator = options.keyGenerator || defaultKeyGenerator;
  const now = options.now || Date.now;
  const store = options.store || new Map();
  const statusCode = options.statusCode || 429;
  const message = options.message || 'Too many requests';

  function cleanup(currentTime = now()) {
    for (const [key, entry] of store.entries()) {
      if (entry.resetTime <= currentTime) {
        store.delete(key);
      }
    }
  }

  const cleanupInterval = options.disableInterval
    ? null
    : setInterval(cleanup, Math.max(windowMs, 1000));

  if (cleanupInterval && typeof cleanupInterval.unref === 'function') {
    cleanupInterval.unref();
  }

  function middleware(req, res, next) {
    const currentTime = now();
    const key = keyGenerator(req);
    let entry = store.get(key);

    if (!entry || entry.resetTime <= currentTime) {
      entry = {
        count: 0,
        resetTime: currentTime + windowMs,
      };
      store.set(key, entry);
    }

    entry.count += 1;

    const remaining = Math.max(max - entry.count, 0);
    const retryAfterSeconds = Math.ceil((entry.resetTime - currentTime) / 1000);

    if (typeof res.setHeader === 'function') {
      res.setHeader('X-RateLimit-Limit', String(max));
      res.setHeader('X-RateLimit-Remaining', String(remaining));
      res.setHeader('X-RateLimit-Reset', String(Math.ceil(entry.resetTime / 1000)));
    }

    if (entry.count > max) {
      if (typeof res.setHeader === 'function') {
        res.setHeader('Retry-After', String(retryAfterSeconds));
      }

      if (typeof options.onLimit === 'function') {
        options.onLimit(req, {
          key,
          limit: max,
          windowMs,
          retryAfterSeconds,
          resetTime: entry.resetTime,
        });
      }

      return res.status(statusCode).send(message);
    }

    return next();
  }

  middleware.store = store;
  middleware.cleanup = cleanup;
  middleware.reset = function reset(key) {
    if (key === undefined) {
      store.clear();
      return;
    }
    store.delete(key);
  };
  middleware.close = function close() {
    if (cleanupInterval) {
      clearInterval(cleanupInterval);
    }
  };

  return middleware;
}

module.exports = {
  createRateLimitMiddleware,
  defaultKeyGenerator,
};
