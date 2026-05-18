const express = require('express');
const { randomUUID } = require('crypto');

const { loadConfig } = require('./config');
const { logger } = require('./logging');
const { createRateLimitMiddleware } = require('./rateLimit');
const { renderRedirectPage } = require('./redirectPage');
const { validateTargetUrl } = require('./validation');

function renderGenericErrorPage() {
  return [
    '<!doctype html>',
    '<html lang="ko">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>잘못된 요청</title>',
    '</head>',
    '<body>',
    '<h1>잘못된 요청</h1>',
    '<p>리다이렉트 링크가 올바르지 않거나 사용할 수 없습니다.</p>',
    '</body>',
    '</html>'
  ].join('');
}

function normalizeValidationResult(result) {
  if (result === true) {
    return { ok: true };
  }

  if (result instanceof URL) {
    return { ok: true, targetUrl: result.toString(), parsedUrl: result };
  }

  if (typeof result === 'string') {
    return { ok: true, targetUrl: result };
  }

  if (result && typeof result === 'object') {
    return {
      ok: result.ok === true || result.valid === true,
      targetUrl: result.targetUrl || result.normalizedUrl || result.value || result.url || result.href,
      parsedUrl: result.parsedUrl || result.urlObject || null,
      reason: result.reason || result.error,
      statusCode: result.statusCode,
    };
  }

  return { ok: false };
}

function getSingleQueryValue(value) {
  if (Array.isArray(value)) {
    return { ok: false, reason: 'multiple_url_values' };
  }

  if (typeof value !== 'string' || value.length === 0) {
    return { ok: false, reason: 'missing_url' };
  }

  return { ok: true, value };
}

function detectClientContext(userAgent = '') {
  return {
    isKakaotalk: userAgent.includes('KAKAOTALK'),
    platform: /Android/.test(userAgent)
      ? 'android'
      : /iPhone|iPad|iPod/.test(userAgent)
        ? 'ios'
        : userAgent
          ? 'desktop'
          : 'unknown',
  };
}

function createApp(options = {}) {
  const app = express();
  const appConfig = loadConfig();
  const appLogger = options.logger || logger;
  const fallbackDelayMs = options.fallbackDelayMs || appConfig.fallbackDelayMs;
  const rateLimitOptions = options.rateLimit || {};
  const validationOptions = {
    allowedHosts: options.allowedHosts || appConfig.allowedHosts,
    maxUrlLength: options.maxUrlLength || appConfig.maxUrlLength,
  };

  app.disable('x-powered-by');

  app.use((req, res, next) => {
    req.requestId = req.get('x-request-id') || randomUUID();
    req.startedAt = process.hrtime.bigint();
    res.setHeader('X-Request-Id', req.requestId);
    next();
  });

  app.get('/health', (req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  const rateLimitMiddleware = createRateLimitMiddleware({
    windowMs: rateLimitOptions.windowMs || appConfig.rateLimitWindowMs,
    max: rateLimitOptions.max || appConfig.rateLimitMax,
    onLimit: (req) => {
      const client = detectClientContext(req.get('user-agent') || '');
      appLogger.info('redirect_request', {
        requestId: req.requestId,
        result: 'blocked',
        reason: 'rate_limited',
        statusCode: 429,
        isKakaotalk: client.isKakaotalk,
        platform: client.platform,
      });
    },
  });

  app.get('/r', rateLimitMiddleware, (req, res) => {
    const client = detectClientContext(req.get('user-agent') || '');
    const queryValue = getSingleQueryValue(req.query.url);

    if (!queryValue.ok) {
      appLogger.info('redirect_request', {
        requestId: req.requestId,
        result: 'blocked',
        reason: queryValue.reason,
        statusCode: 400,
        isKakaotalk: client.isKakaotalk,
        platform: client.platform,
        durationMs: Number((process.hrtime.bigint() - req.startedAt) / 1000000n),
      });
      res.status(400).type('html').send(renderGenericErrorPage());
      return;
    }

    const rawUrl = queryValue.value;
    const validation = normalizeValidationResult(validateTargetUrl(rawUrl, validationOptions));

    if (!validation.ok) {
      appLogger.info('redirect_request', {
        requestId: req.requestId,
        result: 'blocked',
        reason: validation.reason,
        statusCode: 400,
        isKakaotalk: client.isKakaotalk,
        platform: client.platform,
        durationMs: Number((process.hrtime.bigint() - req.startedAt) / 1000000n),
      });
      res.status(400).type('html').send(renderGenericErrorPage());
      return;
    }

    const targetUrl = validation.targetUrl || rawUrl;
    const html = renderRedirectPage({
      targetUrl,
      parsedUrl: validation.parsedUrl,
      userAgent: req.get('user-agent') || '',
      fallbackDelayMs
    });

    appLogger.info('redirect_request', {
      requestId: req.requestId,
      result: 'allowed',
      hostname: validation.parsedUrl?.hostname,
      targetUrl,
      statusCode: 200,
      isKakaotalk: client.isKakaotalk,
      platform: client.platform,
      durationMs: Number((process.hrtime.bigint() - req.startedAt) / 1000000n),
    });
    res.status(200).type('html').send(html);
  });

  return app;
}

module.exports = {
  createApp,
  detectClientContext,
  renderGenericErrorPage,
};
