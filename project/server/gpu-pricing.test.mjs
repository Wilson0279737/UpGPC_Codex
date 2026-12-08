import assert from 'node:assert/strict';
import test from 'node:test';
import { gpuPricingSettings, publicGpuPrices, refreshGpuPrices, updateGpuPrices } from './gpu-pricing.mjs';

const live = { deploy: { context: 'production', published: true } };
const preview = { deploy: { context: 'deploy-preview', published: false } };
const env = {
  CUSTOM_BUILD_GPU_PRICING_MODE: 'live',
  INGRAM_CLIENT_ID: 'fixture-client',
  INGRAM_CLIENT_SECRET: 'fixture-secret',
  INGRAM_CUSTOMER_NUMBER: '20-000000',
  INGRAM_GPU_SKUS: JSON.stringify({
    'msi-rtx-5070-ventus': 'im5070',
    'msi-rtx-5070-ti-ventus': 'im5070ti',
    'unapproved-gpu': 'excluded',
  }),
};
const now = new Date('2026-12-07T21:00:00Z');
const expiresAt = '2026-12-07T22:30:00.000Z';

function product(fields = {}) {
  return {
    ingramPartNumber: 'IM5070', vendorPartNumber: 'G5070-12V2C',
    productAuthorized: true, endUserInfoRequired: false, uom: 'EA',
    availability: { available: true, totalAvailability: 3 },
    pricing: { currencyCode: 'USD', customerPrice: 650 }, ...fields,
  };
}

function supplierResponse(rows) {
  return async url => url.endsWith('/token')
    ? Response.json({ access_token: 'fixture-token', token_type: 'Bearer' })
    : Response.json(rows);
}

test('enables only the correct deployment mode, credentials, and mapped models', () => {
  assert.equal(gpuPricingSettings(live, {}), null);
  assert.equal(gpuPricingSettings(preview, env), null);
  assert.equal(gpuPricingSettings(live, { ...env, INGRAM_CLIENT_SECRET: '' }), null);
  assert.equal(gpuPricingSettings(live, { ...env, INGRAM_GPU_SKUS: 'malformed' }), null);
  assert.equal(gpuPricingSettings(live, {
    ...env, INGRAM_GPU_SKUS: '{"msi-rtx-5070-ventus":"same","msi-rtx-5070-ti-ventus":"same"}',
  }), null);
  const settings = gpuPricingSettings(live, env);
  assert.deepEqual(settings.products, [
    { id: 'msi-rtx-5070-ventus', manufacturerPartNumber: 'G5070-12V2C', ingramPartNumber: 'IM5070' },
    { id: 'msi-rtx-5070-ti-ventus', manufacturerPartNumber: 'G507T-16V3C', ingramPartNumber: 'IM5070TI' },
  ]);
  assert.equal(gpuPricingSettings(preview, { ...env, CUSTOM_BUILD_GPU_PRICING_MODE: 'sandbox' }).mode, 'sandbox');
});

test('queries mapped inventory together and publishes adjusted retail estimates only', async () => {
  const settings = gpuPricingSettings(live, env);
  const calls = [];
  const reply = supplierResponse([
    product(),
    product({
      ingramPartNumber: ' IM5070TI ', vendorPartNumber: 'g507t-16v3c',
      pricing: { currencyCode: 'USD', customerPrice: 750, mapPrice: 1080 },
    }),
  ]);
  const snapshot = await refreshGpuPrices(settings, { now, fetchImpl: async (url, init) => {
    calls.push({ url, init });
    return reply(url);
  } });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://api.ingrammicro.com/oauth/oauth20/token');
  assert.equal(calls[0].init.body.get('client_secret'), 'fixture-secret');
  assert.equal(calls[1].url, 'https://api.ingrammicro.com/resellers/v6/catalog/priceandavailability?includePricing=true&includeAvailability=true');
  assert.equal(calls[1].init.headers.Authorization, 'Bearer fixture-token');
  assert.equal(calls[1].init.headers['IM-CountryCode'], 'US');
  assert.equal(calls[1].init.redirect, 'error');
  assert.deepEqual(JSON.parse(calls[1].init.body), { products: [{ ingramPartNumber: 'IM5070' }, { ingramPartNumber: 'IM5070TI' }] });
  assert.deepEqual(snapshot, {
    prices: {
      'msi-rtx-5070-ventus': { priceCents: 77_500, checkedAt: now.toISOString() },
      'msi-rtx-5070-ti-ventus': { priceCents: 108_000, checkedAt: now.toISOString() },
    },
    expiresAt,
  });
});

test('does not show wrong variants, unavailable items, and unsafe currency or wholesale data', async () => {
  const settings = gpuPricingSettings(live, env);
  const rejected = [
    [product({ vendorPartNumber: 'G5070-12V2CB' })],
    [product({ availability: { available: true, totalAvailability: 0 } })],
    [product({ productAuthorized: false })],
    [product({ productStatusCode: 'E' })],
    [product({ endUserInfoRequired: true })],
    [product({ bundlePartIndicator: true })],
    [product({ uom: 'BOX' })],
    [product({ pricing: { currencyCode: 'CAD', customerPrice: 300 } })],
    [product({ pricing: { currencyCode: 'USD', customerPrice: '650' } })],
    [product({ serviceFees: [{ currencyCode: 'CAD', amount: 5 }] })],
    [product(), product()],
  ];
  for (const rows of rejected) {
    assert.deepEqual((await refreshGpuPrices(settings, { now, fetchImpl: supplierResponse(rows) })).prices, {});
  }
});

test('reads documented partial inventory responses and covers known USD service fees', async () => {
  const settings = gpuPricingSettings(live, env);
  const snapshot = await refreshGpuPrices(settings, {
    now,
    fetchImpl: async url => url.endsWith('/token')
      ? Response.json({ access_token: 'fixture-token', token_type: 'Bearer' })
      : Response.json([
        product({ serviceFees: [{ currencyCode: 'USD', amount: 10 }] }),
        { ingramPartNumber: 'IM5070TI', productStatusCode: 'E' },
      ], { status: 207 }),
  });
  assert.deepEqual(snapshot.prices, { 'msi-rtx-5070-ventus': { priceCents: 78_500, checkedAt: now.toISOString() } });
});

test('public reads respect expiry and strip prices for unconfigured products and private fields', () => {
  const { products } = gpuPricingSettings(live, env);
  const valid = { priceCents: 77_274, checkedAt: now.toISOString() };
  const snapshot = { prices: {
    'msi-rtx-5070-ventus': { ...valid, wholesaleCents: 65_000 },
    'unapproved-gpu': valid,
  }, expiresAt };
  assert.deepEqual(publicGpuPrices(snapshot, products, now), { prices: { 'msi-rtx-5070-ventus': valid }, expiresAt });
  assert.deepEqual(publicGpuPrices(snapshot, products, new Date(expiresAt)), { prices: {} });
  assert.deepEqual(publicGpuPrices({ ...snapshot, expiresAt: '2026-12-08T01:00:00.000Z' }, products, now), { prices: {} });
});

test('when refresh fails, invalidates the last snapshot with a conditional write', async () => {
  const settings = gpuPricingSettings(live, env);
  const writes = [];
  const store = {
    async getWithMetadata() { return { etag: 'current-version' }; },
    async setJSON(key, data, condition) { writes.push({ key, data, condition }); },
  };
  await assert.rejects(updateGpuPrices(settings, {
    store, async load() { throw new Error('Supplier price request failed.'); },
  }), /Supplier price request failed/);
  assert.deepEqual(writes[0].data.snapshot, { prices: {} });
  assert.deepEqual(writes[0].condition, { onlyIfMatch: 'current-version' });
});
