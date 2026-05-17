const assert = require('node:assert/strict');
const { after, before, describe, test } = require('node:test');

const { startTestServer } = require('./helpers/http-server');
const { loadCreateApp } = require('./helpers/module-loader');

process.env.ALLOWED_HOSTS = 'amazon.com,www.amazon.com';
process.env.FALLBACK_DELAY_MS = '1200';
process.env.RATE_LIMIT_MAX = '1000';

let testServer;

before(async () => {
  const createApp = await loadCreateApp();
  const app = await createApp({
    allowedHosts: ['amazon.com', 'www.amazon.com'],
    fallbackDelayMs: 1200,
    logger: {
      info: () => {},
      warn: () => {},
      error: () => {},
      debug: () => {},
    },
    rateLimit: {
      windowMs: 60_000,
      max: 1000,
    },
  });

  testServer = await startTestServer(app);
});

after(async () => {
  if (testServer) {
    await testServer.close();
  }
});

async function request(path) {
  return fetch(`${testServer.baseUrl}${path}`, {
    redirect: 'manual',
  });
}

describe('redirect server', () => {
  test('/health responds with 200', async () => {
    const response = await request('/health');

    assert.equal(response.status, 200);
  });

  test('/r returns redirect HTML for a valid Amazon target', async () => {
    const targetUrl = 'https://www.amazon.com/dp/B08R283HC3';
    const response = await request(`/r?url=${encodeURIComponent(targetUrl)}`);
    const body = await response.text();

    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') || '', /html/i);
    assert.match(body, /<a\b/i, 'expected a manual fallback link');
    assert.match(body, /href=["']https:\/\/www\.amazon\.com\/dp\/B08R283HC3["']/);
    assert.match(body, /https:\/\/www\.amazon\.com\/dp\/B08R283HC3/);
  });

  test('/r rejects invalid targets with 400', async () => {
    const response = await request('/r?url=https%3A%2F%2Fevil.example%2Fphishing');

    assert.equal(response.status, 400);
  });

  test('/r applies rate limiting', async () => {
    const createApp = await loadCreateApp();
    const app = await createApp({
      allowedHosts: ['amazon.com', 'www.amazon.com'],
      logger: {
        info: () => {},
        warn: () => {},
        error: () => {},
        debug: () => {},
      },
      rateLimit: {
        windowMs: 60_000,
        max: 1,
      },
    });
    const limitedServer = await startTestServer(app);
    const targetUrl = encodeURIComponent('https://www.amazon.com/dp/B08R283HC3');

    try {
      const firstResponse = await fetch(`${limitedServer.baseUrl}/r?url=${targetUrl}`);
      const secondResponse = await fetch(`${limitedServer.baseUrl}/r?url=${targetUrl}`);

      assert.equal(firstResponse.status, 200);
      assert.equal(secondResponse.status, 429);
      assert.equal(secondResponse.headers.get('retry-after') !== null, true);
    } finally {
      await limitedServer.close();
    }
  });
});
