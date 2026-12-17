import assert from 'node:assert/strict';
import test from 'node:test';
import { createInventoryReceiver } from './receiver.mjs';
import { lifetime, minute, publicInventory, validateSnapshot } from './snapshot.mjs';
import {
  destination, editFacebook, importFacebook, newSettings, publicKey, publish,
  readFacebook, refresh, SetupError, website,
} from './sync.mjs';

const now = Date.parse('2026-12-17T01:00:00.000Z');
const iso = (offset = 0) => new Date(now + offset).toISOString();
const preview = 'https://deploy-preview-42--website3-2.netlify.app';
const empty = () => ({ sources: [], managedFacebookIds: [] });
const source = (cache, name) => cache.sources.find(entry => entry.source === name);
const feed = (items, offset = 0) => ({ items, checkedAt: iso(offset), count: items.length, complete: true });
const facebook = {
  url: 'https://m.facebook.com/marketplace/item/123?ref=share',
  status: 'available', title: '  Gaming PC 🎮  ', price: 1234.56,
};
const ebay = { id: '45', title: 'Desktop', url: 'https://www.ebay.com/itm/45', price: '$800.00' };
const catalog = { id: '67', title: 'Monitor', url: 'https://shop.example.test/monitor', price: '$99.95' };

test('Facebook edits canonicalize links and prices, replace the same ID and hide unavailable items', () => {
  const cache = empty();
  editFacebook(cache, facebook, now);
  assert.deepEqual(source(cache, 'facebook').items, [{
    id: '123', title: 'Gaming PC 🎮', price: '$1,234.56',
    url: 'https://www.facebook.com/marketplace/item/123/', endsAt: iso(lifetime.facebook),
  }]);
  for (const status of ['pending', 'sold', 'removed']) {
    editFacebook(cache, { ...facebook, price: 0 }, now + 1);
    assert.deepEqual(source(cache, 'facebook').items.map(row => row.price), ['$0.00']);
    editFacebook(cache, { id: '123', status }, now + 2);
    assert.deepEqual(source(cache, 'facebook').items, []);
    assert.deepEqual(cache.managedFacebookIds, ['123']);
  }
  for (const price of [-1, NaN, Infinity, '12', 9.999, 10000001]) {
    assert.throws(() => readFacebook({ ...facebook, price }, now), SetupError);
  }
});

test('editing another listing never renews an older item or revives an expired CMS listing', () => {
  const cache = empty();
  editFacebook(cache, facebook, now);
  editFacebook(cache, { ...facebook, id: '234', url: undefined }, now + minute);
  const visible = offset => publicInventory(cache, now + offset);
  assert.equal(visible(lifetime.facebook - 1).sources[0].items.length, 2);
  assert.deepEqual(visible(lifetime.facebook).sources[0].items.map(item => item.id), ['234']);
  assert.deepEqual(visible(lifetime.facebook + minute), { sources: [], managedFacebookIds: ['123', '234'] });
});

test('complete exports replace inventory and remember sold and omitted IDs across cache reloads', () => {
  const cache = empty();
  importFacebook(cache, feed([facebook, { id: '99', status: 'pending' }], -minute), now);
  const newer = feed([{ id: '123', status: 'sold' }, { ...facebook, id: '88', url: undefined }]);
  importFacebook(cache, newer, now);
  const saved = JSON.parse(JSON.stringify(cache));
  assert.deepEqual(source(saved, 'facebook').items.map(item => item.id), ['88']);
  for (const offset of [-1, 0]) {
    importFacebook(saved, feed([facebook], offset), now + minute);
    assert.deepEqual(saved, cache);
  }
  importFacebook(saved, feed([], minute), now + minute);
  assert.deepEqual(source(saved, 'facebook').items, []);
  assert.deepEqual(new Set(saved.managedFacebookIds), new Set(['123', '99', '88']));
});

test('stale, future, malformed or incomplete exports cannot replace a known good list', () => {
  const cache = empty();
  importFacebook(cache, feed([facebook], -minute), now);
  const initial = structuredClone(cache);
  for (const exportData of [
    feed([], -lifetime.facebook), feed([], 1), { ...feed([]), checkedAt: 'yesterday' },
    { ...feed([]), complete: false }, { ...feed([]), count: 1 },
    feed([facebook, { id: '123', status: 'sold' }]), feed([null]),
    feed([{ ...facebook, status: 'unknown' }]), feed([{ ...facebook, url: 'https://example.test/item/123' }]),
    feed([{ ...facebook, image: 'javascript:bad()' }]), feed([{ ...facebook, title: '  ' }]),
  ]) {
    assert.throws(() => importFacebook(cache, exportData, now));
    assert.deepEqual(cache, initial);
  }
});

test('manual edits and exports at the ID limit can update existing listings without corrupting the cache', () => {
  const cache = { sources: [], managedFacebookIds: Array.from({ length: 10000 }, (_, i) => String(i + 1)) };
  editFacebook(cache, facebook, now);
  const saved = structuredClone(cache);
  const extra = { id: '10001', status: 'sold' };
  assert.throws(() => editFacebook(cache, extra, now + 1), SetupError);
  assert.throws(() => importFacebook(cache, feed([extra], 1), now + 1), SetupError);
  assert.deepEqual(cache, saved);
  editFacebook(cache, { id: '123', status: 'sold' }, now + 2);
  assert.deepEqual(source(cache, 'facebook').items, []);
  assert.equal(cache.managedFacebookIds.length, 10000);
});

test('a failed source keeps its original expiry while other prices and sales continue to sync', async () => {
  const settings = { ebay: {}, catalog: {}, watch: true };
  const cache = empty();
  const first = { ebay: async () => [ebay], catalog: async () => [catalog] };
  await refresh(cache, settings, () => feed([facebook]), first, () => now);
  const previous = structuredClone(source(cache, 'ebay'));
  const fail = async () => { throw new Error('secret-provider-detail'); };
  const partial = { ebay: fail, catalog: async () => [{ ...catalog, price: '$85.00' }] };
  await refresh(cache, settings, fail, partial, () => now + minute);
  assert.deepEqual(source(cache, 'ebay'), previous);
  assert.equal(source(cache, 'catalog').items[0].price, '$85.00');
  assert.equal(source(cache, 'facebook').checkedAt, iso());
  assert.deepEqual(Object.keys(cache.issues).sort(), ['ebay', 'facebook']);
  assert.doesNotMatch(JSON.stringify(cache), /secret-provider-detail/);
  const end = lifetime.ebay;
  await refresh(cache, settings, () => feed([], end), { ebay: fail, catalog: async () => [] }, () => now + end);
  assert.equal(source(cache, 'ebay'), undefined);
  assert.deepEqual(source(cache, 'catalog').items, []);
  assert.deepEqual(source(cache, 'facebook').items, []);
  assert.deepEqual(cache.managedFacebookIds, ['123']);
  assert.deepEqual(Object.keys(cache.issues), ['ebay']);
  await refresh(cache, settings, () => feed([], end), first, () => now + end + 1);
  assert.deepEqual(cache.issues, {});
  assert.equal(source(cache, 'ebay').checkedAt, iso(end + 1));
});

test('snapshot validation rejects future checks, excessive lifetimes, duplicate IDs and unsafe links', () => {
  const entry = { source: 'ebay', checkedAt: iso(), expiresAt: iso(lifetime.ebay), items: [ebay] };
  const snapshot = { ...empty(), audience: preview, issuedAt: iso(), sources: [entry] };
  for (const patch of [
    { checkedAt: iso(1) }, { expiresAt: iso(lifetime.ebay + 1) }, { expiresAt: iso() },
    { items: [ebay, ebay] }, { items: [{ ...ebay, url: 'https://www.ebay.com/itm/99' }] },
    { source: 'catalog', items: [{ ...catalog, url: 'https://shop.example.test/?access_token=private' }] },
    { items: [{ ...ebay, title: 'Line\nbreak' }] },
  ]) {
    assert.throws(() => validateSnapshot({ ...snapshot, sources: [{ ...entry, ...patch }] }));
  }
  assert.throws(() => validateSnapshot({ ...snapshot, sources: [entry, entry] }));
  const local = empty();
  editFacebook(local, facebook, now);
  assert.throws(() => validateSnapshot({ ...snapshot, sources: local.sources }));
});

// Use real signing, Request/Response, and receiver logic. Only storage and
// transport are in memory, so these tests never contact a live store.
function connect(settings) {
  let current = null;
  let clock = now;
  const production = settings.target === website;
  const context = { deploy: { context: production ? 'production' : 'deploy-preview' } };
  const store = {
    getWithMetadata: async () => current,
    async setJSON(name, data, condition) {
      assert.deepEqual(condition, current ? { onlyIfMatch: current.etag } : { onlyIfNew: true });
      current = { data, etag: data.issuedAt };
      return { modified: true };
    },
  };
  const receive = createInventoryReceiver({
    env: {
      INVENTORY_PUBLIC_KEY: publicKey(settings.production),
      INVENTORY_PREVIEW_PUBLIC_KEY: publicKey(settings.preview),
    },
    now: () => clock,
    [production ? 'getStore' : 'getDeployStore']: () => store,
  });
  const endpoint = settings.target + '/api/inventory';
  return {
    time: value => { clock = value; },
    async get() {
      const response = await receive(new Request(endpoint), context);
      assert.equal(response.status, 200);
      return response.json();
    },
    post(url, options) {
      assert.equal(url, endpoint);
      assert.equal(options.method, 'POST');
      assert.equal(options.redirect, 'error');
      assert.ok(options.signal instanceof AbortSignal);
      assert.doesNotMatch(JSON.stringify(options), /PRIVATE KEY|secret-provider-detail|privateField/);
      return receive(new Request(url, options), context);
    },
  };
}

test('the signed update round trip hides private fields, expires auctions, and propagates Facebook sales', async () => {
  for (const target of [preview, website]) {
    const settings = { ...newSettings(), target, ebay: { refreshToken: 'secret-provider-detail' } };
    const site = connect(settings);
    const cache = empty();
    const auction = { ...ebay, auction: true, endsAt: iso(minute) };
    await refresh(cache, settings, undefined, { ebay: async () => [auction] }, () => now);
    editFacebook(cache, facebook, now);
    cache.issues = { catalog: 'secret-provider-detail' };
    source(cache, 'ebay').items[0].privateField = 'secret-provider-detail';
    source(cache, 'ebay').items[0].image = 'https://tracking.example.test/photo.jpg';
    await publish(cache, settings, now, site.post);
    assert.deepEqual(cache.published, { at: iso(), target });
    assert.deepEqual(source(await site.get(), 'ebay').items, [auction]);
    assert.equal(source(await site.get(), 'facebook').items[0].price, '$1,234.56');
    site.time(now + minute);
    assert.deepEqual(source(await site.get(), 'ebay').items, []);
    editFacebook(cache, { id: '123', status: 'sold' }, now + minute);
    await publish(cache, settings, now + minute, site.post);
    assert.deepEqual(source(await site.get(), 'facebook').items, []);
    site.time(now + minute + lifetime.facebook);
    assert.deepEqual(await site.get(), { sources: [], managedFacebookIds: ['123'] });
  }
});

test('server clock skew, replay and signing with the wrong key cannot advance the publication receipt', async () => {
  const settings = { ...newSettings(), target: preview };
  const site = connect(settings);
  const cache = empty();
  await publish(cache, settings, now, site.post);
  for (const offset of [-5 * minute - 1, 0, 5 * minute + 1]) {
    await assert.rejects(publish(cache, settings, now + offset, site.post), SetupError);
  }
  const wrong = { ...settings, preview: settings.production };
  await assert.rejects(publish(cache, wrong, now + 1, site.post), SetupError);
  assert.deepEqual(cache.published, { at: iso(), target: preview });
});

test('publishing stays local by default and refuses untrusted destinations and invalid receipts', async () => {
  const settings = newSettings();
  const cache = empty();
  const noNetwork = () => assert.fail('Unexpected network call');
  await publish(cache, settings, now, noNetwork);
  assert.equal(cache.published, undefined);
  for (const url of [website + '/path', preview + '.attacker.test', 'http://upgradegamingpcs.com', 'https://example.test']) {
    assert.throws(() => destination(url), SetupError);
    await assert.rejects(publish(cache, { ...settings, target: url }, now, noNetwork), SetupError);
  }
  settings.target = preview;
  for (const response of [
    new Response('error', { status: 503 }), new Response('<html>fallback</html>'),
    Response.json({ accepted: false, issuedAt: iso() }), Response.json({ accepted: true, issuedAt: iso(-1) }),
    Response.json({ accepted: true }), Response.json(null),
  ]) {
    await assert.rejects(publish(cache, settings, now, async () => response));
    assert.equal(cache.published, undefined);
  }
});

test('the publication size limit counts UTF-8 bytes before sending a snapshot', async () => {
  const cache = empty();
  const title = 'é'.repeat(256);
  const items = Array.from({ length: 4000 }, (_, i) => ({ ...catalog, id: String(i + 1), title }));
  cache.sources.push({ source: 'catalog', checkedAt: iso(), expiresAt: iso(minute), items });
  const settings = { ...newSettings(), target: preview };
  await assert.rejects(publish(cache, settings, now, () => assert.fail('Oversized request')), SetupError);
  assert.equal(cache.published, undefined);
});
