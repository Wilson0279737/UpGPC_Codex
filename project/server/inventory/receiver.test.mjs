import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import test from 'node:test';
import inventory, { config } from '../../netlify/functions/inventory.mjs';
import { createInventoryReceiver } from './receiver.mjs';
import { maxBytes, minute } from './snapshot.mjs';

const origin = 'https://shop.example.test';
const endpoint = origin + '/api/inventory';
const now = Date.parse('2026-12-17T01:00:00.000Z');
const iso = (offset = 0) => new Date(now + offset).toISOString();
const empty = { sources: [], managedFacebookIds: [] };
const snapshot = { audience: origin, issuedAt: iso(), ...empty };
const production = { deploy: { context: 'production' } };
const preview = { deploy: { context: 'deploy-preview' } };
const liveKeys = generateKeyPairSync('ed25519');
const previewKeys = generateKeyPairSync('ed25519');
const spki = keys => keys.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
const env = { INVENTORY_PUBLIC_KEY: spki(liveKeys), INVENTORY_PREVIEW_PUBLIC_KEY: spki(previewKeys) };

function post(data = snapshot, keys = liveKeys, options = {}) {
  const body = Buffer.isBuffer(data) ? data : Buffer.from(JSON.stringify(data));
  const signature = sign(null, body, keys.privateKey).toString('base64url');
  return new Request(endpoint, {
    method: 'POST', body: options.body ?? body,
    headers: { 'content-type': 'application/json', 'x-inventory-signature': signature, ...options.headers },
  });
}

function setup(overrides = {}) {
  const opens = [];
  const writes = [];
  const values = {};
  function open(scope, options) {
    opens.push({ scope, ...options });
    return {
      async getWithMetadata(name, { type }) {
        assert.equal(name, 'current');
        assert.equal(type, 'json');
        return values[scope] ?? null;
      },
      async setJSON(name, data, condition) {
        assert.equal(name, 'current');
        writes.push(condition);
        const prior = values[scope];
        if (prior ? condition.onlyIfMatch !== prior.etag : !condition.onlyIfNew) return { modified: false };
        values[scope] = { data, etag: 'etag-' + writes.length };
        return { modified: true };
      },
    };
  }
  const handle = createInventoryReceiver({
    getStore: options => open('production', options),
    getDeployStore: options => open('preview', options),
    now: () => now, env, ...overrides,
  });
  return { handle, opens, writes, values };
}

test('Netlify routes the inventory endpoint and limits methods to GET and POST', async () => {
  assert.equal(config.path, '/api/inventory');
  const res = await inventory(new Request(endpoint, { method: 'DELETE' }), production);
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('Allow'), 'GET, POST');
});

test('reads an empty store, verifies a signed update and returns only unexpired public fields', async () => {
  const { handle, opens, writes, values } = setup();
  assert.deepEqual(await (await handle(new Request(endpoint), production)).json(), empty);
  const source = {
    source: 'ebay', checkedAt: iso(-minute), expiresAt: iso(minute),
    items: [{ id: '12', url: 'https://www.ebay.com/itm/12', title: 'PC 🎮' }],
  };
  const expired = { ...source, source: 'catalog', expiresAt: iso(), items: [] };
  const signed = { ...snapshot, sources: [source, expired], managedFacebookIds: ['42'] };
  const result = await handle(post({ ...signed, privateField: 'must not appear' }), production);
  assert.deepEqual(await result.json(), { accepted: true, issuedAt: snapshot.issuedAt });
  assert.deepEqual(values.production.data, signed);
  const read = await handle(new Request(endpoint), production);
  assert.equal(read.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await read.json(), { sources: [source], managedFacebookIds: ['42'] });
  assert.equal((await handle(post({ ...snapshot, issuedAt: iso(1) }), production)).status, 200);
  assert.deepEqual(await (await handle(new Request(endpoint), production)).json(), empty);
  assert.deepEqual(writes, [{ onlyIfNew: true }, { onlyIfMatch: 'etag-1' }]);
  assert.ok(opens.every(call => call.consistency === 'strong' && call.scope === 'production'));
});

test('uses separate preview stores and keys and disables writes without a valid Ed25519 key', async () => {
  const { handle, opens, values } = setup();
  assert.equal((await handle(post(), preview)).status, 401);
  assert.equal((await handle(post(snapshot, previewKeys), production)).status, 401);
  assert.equal((await handle(post(snapshot, previewKeys), preview)).status, 200);
  assert.deepEqual(opens, [{ scope: 'preview', name: 'inventory', consistency: 'strong' }]);
  assert.deepEqual(values.preview.data, snapshot);
  assert.equal(values.production, undefined);
  for (const wrongKey of [undefined, 'garbage', spki(generateKeyPairSync('ed448'))]) {
    const disabled = setup({ env: { ...env, INVENTORY_PUBLIC_KEY: wrongKey, INVENTORY_PREVIEW_PUBLIC_KEY: wrongKey } });
    assert.equal((await disabled.handle(post(), production)).status, 503);
    assert.equal((await disabled.handle(post(), preview)).status, 503);
    assert.deepEqual(disabled.opens, []);
  }
  assert.equal((await handle(post())).status, 503);
});

test('authenticates raw bytes, checks time and audience, and rejects malformed bodies before storage', async () => {
  const { handle, opens } = setup();
  for (const [request, expected] of [
    [post(snapshot, liveKeys, { body: JSON.stringify(snapshot) + ' ' }), 401],
    [post(snapshot, liveKeys, { headers: { 'x-inventory-signature': '' } }), 401],
    [post({ ...snapshot, audience: 'https://other.test' }), 403],
    [post({ ...snapshot, issuedAt: iso(-5 * minute - 1) }), 400],
    [post({ ...snapshot, issuedAt: iso(5 * minute + 1) }), 400],
    [post({ ...snapshot, sources: [null] }), 400],
    [post(Buffer.from([0xff])), 400],
    [post(Buffer.from('{')), 400],
    [post(snapshot, liveKeys, { headers: { 'content-length': String(maxBytes + 1) } }), 413],
    [post(snapshot, liveKeys, { body: Buffer.alloc(maxBytes + 1) }), 413],
  ]) {
    assert.equal((await handle(request, production)).status, expected);
  }
  assert.deepEqual(opens, []);
});

test('blocks replays, rollback and concurrent replacement without an unconditional retry', async () => {
  const { handle, writes } = setup();
  assert.equal((await handle(post(), production)).status, 200);
  assert.equal((await handle(post(), production)).status, 409);
  assert.equal((await handle(post({ ...snapshot, issuedAt: iso(-1) }), production)).status, 409);
  assert.equal(writes.length, 1);
  let attempts = 0;
  const race = setup({ getStore: () => ({
    getWithMetadata: async () => ({ data: snapshot, etag: 'old' }),
    setJSON: async () => { attempts++; return { modified: false }; },
  }) });
  assert.equal((await race.handle(post({ ...snapshot, issuedAt: iso(1) }), production)).status, 409);
  assert.equal(attempts, 1);
});

test('conceals storage errors and fails closed when the existing blob lacks an ETag', async () => {
  const failing = setup({ getStore: () => { throw new Error('secret internal details'); } });
  for (const request of [post(), new Request(endpoint)]) {
    const res = await failing.handle(request, production);
    assert.equal(res.status, 503);
    assert.doesNotMatch(await res.text(), /secret/);
  }
  const { handle, values, writes } = setup();
  values.production = { data: snapshot };
  assert.equal((await handle(post({ ...snapshot, issuedAt: iso(1) }), production)).status, 503);
  assert.deepEqual(writes, []);
});
