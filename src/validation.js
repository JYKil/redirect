'use strict';

const {
  DEFAULT_MAX_URL_LENGTH,
  config,
  normalizeHostname,
} = require('./config');

const DANGEROUS_PROTOCOLS = new Set([
  'javascript:',
  'data:',
  'file:',
  'intent:',
  'blob:',
  'vbscript:',
]);

function reject(reason, statusCode = 400) {
  return { ok: false, reason, statusCode };
}

function normalizeAllowedHosts(allowedHosts) {
  if (!Array.isArray(allowedHosts)) {
    return new Set(config.allowedHosts);
  }

  return new Set(allowedHosts.map(normalizeHostname).filter(Boolean));
}

function decodeTargetUrl(rawUrl) {
  const value = String(rawUrl).trim();

  try {
    return decodeURIComponent(value);
  } catch (error) {
    return null;
  }
}

function validateTargetUrl(rawUrl, options = {}) {
  if (Array.isArray(rawUrl)) {
    return reject('multiple_url_values');
  }

  if (rawUrl === undefined || rawUrl === null || rawUrl === '') {
    return reject('missing_url');
  }

  if (typeof rawUrl !== 'string' && typeof rawUrl !== 'number') {
    return reject('parse_failed');
  }

  const decodedUrl = decodeTargetUrl(rawUrl);
  if (!decodedUrl) {
    return reject('parse_failed');
  }

  const maxLength = options.maxLength || options.maxUrlLength || DEFAULT_MAX_URL_LENGTH;
  if (decodedUrl.length > maxLength) {
    return reject('url_too_long');
  }

  let url;
  try {
    url = new URL(decodedUrl);
  } catch (error) {
    return reject('parse_failed');
  }

  if (DANGEROUS_PROTOCOLS.has(url.protocol)) {
    return reject('invalid_protocol');
  }

  if (url.protocol !== 'https:') {
    return reject('invalid_protocol');
  }

  if (url.username || url.password) {
    return reject('credentials_not_allowed');
  }

  const hostname = normalizeHostname(url.hostname);
  const allowedHosts = normalizeAllowedHosts(options.allowedHosts);
  if (!allowedHosts.has(hostname)) {
    return reject('invalid_host');
  }

  return {
    ok: true,
    url,
    parsedUrl: url,
    targetUrl: url.href,
    hostname,
  };
}

module.exports = {
  DANGEROUS_PROTOCOLS,
  validateTargetUrl,
};
