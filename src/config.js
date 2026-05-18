'use strict';

const DEFAULT_PORT = 3001;
const DEFAULT_ALLOWED_HOSTS = ['amazon.com', 'www.amazon.com'];
const DEFAULT_FALLBACK_DELAY_MS = 1200;
const DEFAULT_RATE_LIMIT_WINDOW_MS = 60000;
const DEFAULT_RATE_LIMIT_MAX = 120;
const DEFAULT_LOG_LEVEL = 'info';
const DEFAULT_MAX_URL_LENGTH = 2048;

function parseInteger(value, defaultValue) {
  if (value === undefined || value === null || value === '') {
    return defaultValue;
  }

  const parsed = Number.parseInt(String(value), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : defaultValue;
}

function normalizeHostname(hostname) {
  return String(hostname || '')
    .trim()
    .toLowerCase()
    .replace(/\.$/, '');
}

function parseAllowedHosts(value) {
  const source = value === undefined || value === null || value === ''
    ? DEFAULT_ALLOWED_HOSTS.join(',')
    : String(value);

  const hosts = source
    .split(',')
    .map(normalizeHostname)
    .filter(Boolean);

  return Array.from(new Set(hosts));
}

function loadConfig(env = process.env) {
  return {
    port: parseInteger(env.PORT, DEFAULT_PORT),
    baseUrl: env.BASE_URL || '',
    allowedHosts: parseAllowedHosts(env.ALLOWED_HOSTS),
    fallbackDelayMs: parseInteger(env.FALLBACK_DELAY_MS, DEFAULT_FALLBACK_DELAY_MS),
    rateLimitWindowMs: parseInteger(env.RATE_LIMIT_WINDOW_MS, DEFAULT_RATE_LIMIT_WINDOW_MS),
    rateLimitMax: parseInteger(env.RATE_LIMIT_MAX, DEFAULT_RATE_LIMIT_MAX),
    logLevel: env.LOG_LEVEL || DEFAULT_LOG_LEVEL,
    maxUrlLength: DEFAULT_MAX_URL_LENGTH,
  };
}

const config = loadConfig();

module.exports = {
  DEFAULT_PORT,
  DEFAULT_ALLOWED_HOSTS,
  DEFAULT_FALLBACK_DELAY_MS,
  DEFAULT_RATE_LIMIT_WINDOW_MS,
  DEFAULT_RATE_LIMIT_MAX,
  DEFAULT_LOG_LEVEL,
  DEFAULT_MAX_URL_LENGTH,
  config,
  loadConfig,
  normalizeHostname,
  parseAllowedHosts,
  parseInteger,
};
