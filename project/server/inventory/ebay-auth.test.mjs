import assert from 'node:assert/strict';
import test from 'node:test';
import { ebayConsentUrl, exchangeEbayCode } from './ebay-auth.mjs';

const clientId = 'example-PCstore-PRD-abc';
const ruName = 'Store_Owner-Example_Store-abc';
const state = 'test-state-9ha1bBs_kkU0rkinQ';
const encodedCode = 'v%5E1.1%23i%5E1%23test%2B%2F%25%3D';
const callbackUrl = `https://store.example.test/approved?state=${state}&code=${encodedCode}&expires_in=299`;
const settings = { clientId, ruName, state, clientSecret: 'test-secret', callbackUrl };

test('requests only the base scope and never puts private fields into the consent URL', () => {
  const url = new URL(ebayConsentUrl(settings));
  assert.equal(url.origin + url.pathname, 'https://auth.ebay.com/oauth2/authorize');
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    client_id: clientId, redirect_uri: ruName, response_type: 'code',
    scope: 'https://api.ebay.com/oauth/api_scope', state,
  });
  for (const invalid of [{ clientId: '' }, { ruName: callbackUrl }, { state: '' }, { state: 'short' }]) {
    assert.throws(() => ebayConsentUrl({ ...settings, ...invalid }), /eBay/);
  }
});

test('exchanges the code once at the production endpoint and returns only the refresh token', async () => {
  const calls = [];
  const refresh = 'v^1.1#refresh+/=';
  const received = await exchangeEbayCode(settings, async (url, options) => {
    calls.push({ url, ...options });
    return Response.json({ access_token: 'temporary-access', refresh_token: refresh });
  });
  assert.equal(received, refresh);
  assert.equal(calls.length, 1);
  const [call] = calls;
  assert.equal(call.url, 'https://api.ebay.com/identity/v1/oauth2/token');
  assert.equal(call.method, 'POST');
  assert.equal(call.redirect, 'error');
  assert.ok(call.signal instanceof AbortSignal);
  assert.equal(call.headers.Authorization, 'Basic ' + Buffer.from(`${clientId}:test-secret`).toString('base64'));
  assert.equal(call.headers['Content-Type'], 'application/x-www-form-urlencoded');
  assert.deepEqual(Object.fromEntries(new URLSearchParams(call.body)), {
    grant_type: 'authorization_code', code: 'v^1.1#i^1#test+/%=', redirect_uri: ruName,
  });
  assert.ok(call.body.includes('code=' + encodedCode));
});

test('rejects missing or mismatched state, invalid credentials and ambiguous redirects before connecting', async () => {
  let requests = 0;
  const invalidUrls = [
    '', 'not a URL', callbackUrl.replace('https:', 'http:'), callbackUrl.replace('store.', 'user:pass@store.'),
    callbackUrl.replace(state, 'wrong'), callbackUrl.replace('state=', 'other='),
    callbackUrl + '&state=' + state, callbackUrl + '&code=duplicate', callbackUrl + '#code=fragment',
    callbackUrl.replace(encodedCode, ''), callbackUrl.replace(encodedCode, 'x'.repeat(1025)),
    callbackUrl.replace(encodedCode, '%ZZ'), callbackUrl.replace(encodedCode, '%0a'),
    callbackUrl + '&error=access_denied',
  ];
  const cases = [...invalidUrls.map(callbackUrl => ({ callbackUrl })), { clientSecret: '' }, { state: undefined }];
  for (const patch of cases) {
    await assert.rejects(exchangeEbayCode({ ...settings, ...patch }, async () => { requests++; }), /eBay/);
  }
  assert.equal(requests, 0);
});

test('does not retry, follow redirects or echo credentials in errors', async () => {
  const sensitive = settings.clientSecret + callbackUrl;
  for (const failure of [
    new Error(sensitive), new DOMException(sensitive, 'TimeoutError'),
    new Response(sensitive), new Response(sensitive, { status: 500 }),
    Response.json({ error: sensitive }, { status: 400 }), Response.redirect(callbackUrl),
    Response.json({ access_token: sensitive }), Response.json({ refresh_token: 'invalid token' }),
    Response.json({ error: sensitive, refresh_token: 'invalid' }),
  ]) {
    let requests = 0;
    await assert.rejects(exchangeEbayCode(settings, async () => {
      requests++;
      if (failure instanceof Error) throw failure;
      return failure;
    }), error => {
      assert.match(error.message, /eBay/);
      for (const secret of [settings.clientSecret, encodedCode, state]) assert.equal(error.stack.includes(secret), false);
      return true;
    });
    assert.equal(requests, 1);
  }
});
