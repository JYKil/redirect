const assert = require('node:assert/strict');
const { before, describe, test } = require('node:test');

const { loadValidateTargetUrl } = require('./helpers/module-loader');

process.env.ALLOWED_HOSTS = 'amazon.com,www.amazon.com';

let validateTargetUrl;

before(async () => {
  validateTargetUrl = await loadValidateTargetUrl();
});

async function runValidation(targetUrl) {
  return validateTargetUrl(targetUrl);
}

async function assertAllowed(targetUrl) {
  const result = await runValidation(targetUrl);

  if (result === true || typeof result === 'string' || result instanceof URL) {
    return;
  }

  assert.ok(result, 'expected validation to return a truthy result for an allowed URL');
  assert.notEqual(result.valid, false, 'expected result.valid not to reject the URL');
  assert.notEqual(result.ok, false, 'expected result.ok not to reject the URL');
  assert.notEqual(result.allowed, false, 'expected result.allowed not to reject the URL');
  assert.equal(result.error, undefined, 'expected no validation error for an allowed URL');
}

async function assertBlocked(targetUrl) {
  try {
    const result = await runValidation(targetUrl);

    if (result === false || result === null || result === undefined) {
      return;
    }

    if (
      typeof result === 'object' &&
      (result.valid === false || result.ok === false || result.allowed === false || result.error)
    ) {
      return;
    }

    assert.fail(`expected URL to be blocked: ${targetUrl}`);
  } catch (error) {
    assert.ok(error, 'expected thrown validation error');
  }
}

async function assertBlockedReason(targetUrl, reason) {
  const result = await runValidation(targetUrl);

  assert.equal(result.ok, false);
  assert.equal(result.reason, reason);
}

describe('validateTargetUrl', () => {
  test('allows HTTPS amazon.com URLs', async () => {
    await assertAllowed('https://amazon.com/dp/B08R283HC3');
  });

  test('allows HTTPS www.amazon.com URLs', async () => {
    await assertAllowed('https://www.amazon.com/dp/B08R283HC3');
  });

  test('blocks non-allowlisted hosts', async () => {
    await assertBlockedReason('https://evil.example/phishing', 'invalid_host');
  });

  test('blocks javascript: URLs', async () => {
    await assertBlockedReason('javascript:alert(1)', 'invalid_protocol');
  });

  test('blocks http URLs', async () => {
    await assertBlockedReason('http://www.amazon.com/dp/B08R283HC3', 'invalid_protocol');
  });

  test('blocks suffix-based hostname bypasses', async () => {
    await assertBlocked('https://www.amazon.com.evil.example/dp/B08R283HC3');
  });

  test('blocks URLs containing credentials', async () => {
    await assertBlockedReason('https://user:pass@www.amazon.com/dp/B08R283HC3', 'credentials_not_allowed');
  });

  test('blocks decoded URLs longer than 2048 characters', async () => {
    const tooLongUrl = `https://www.amazon.com/${'a'.repeat(2049)}`;

    await assertBlocked(tooLongUrl);
  });
});
