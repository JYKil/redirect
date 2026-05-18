'use strict';

const { config } = require('./config');

const LEVELS = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3,
};

function sanitizeUrlForLog(value) {
  if (!value) {
    return undefined;
  }

  try {
    const url = value instanceof URL ? value : new URL(String(value));
    return {
      protocol: url.protocol,
      hostname: url.hostname,
      pathnameLength: url.pathname.length,
    };
  } catch (error) {
    return { invalid: true };
  }
}

function sanitizeLogFields(fields = {}) {
  const sanitized = { ...fields };

  delete sanitized.url;
  delete sanitized.targetUrl;
  delete sanitized.query;
  delete sanitized.queryString;

  if (fields.hostname) {
    sanitized.hostname = fields.hostname;
  }

  if (fields.targetUrl || fields.url) {
    sanitized.target = sanitizeUrlForLog(fields.targetUrl || fields.url);
  }

  return sanitized;
}

function createLogger(options = {}) {
  const level = options.level || config.logLevel;
  const threshold = LEVELS[level] === undefined ? LEVELS.info : LEVELS[level];
  const sink = options.sink || console;

  function write(levelName, message, fields) {
    if (LEVELS[levelName] > threshold) {
      return;
    }

    const payload = {
      level: levelName,
      event: message,
      ...sanitizeLogFields(fields),
    };

    const line = JSON.stringify(payload);
    const writer = levelName === 'error' ? sink.error : sink.log;
    writer.call(sink, line);
  }

  return {
    error: (message, fields) => write('error', message, fields),
    warn: (message, fields) => write('warn', message, fields),
    info: (message, fields) => write('info', message, fields),
    debug: (message, fields) => write('debug', message, fields),
  };
}

const logger = createLogger();

module.exports = {
  createLogger,
  logger,
  sanitizeLogFields,
  sanitizeUrlForLog,
};
