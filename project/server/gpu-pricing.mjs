import { randomUUID } from 'node:crypto';
import { getDeployStore, getStore } from '@netlify/blobs';
import pricingPolicy from '../shared/custom-build-pricing.json' with { type: 'json' };

const manufacturerParts = {
  'msi-rtx-5060-ventus': 'G5060-8V2C',
  'sapphire-rx-9060-xt-pulse': '11350-03-20G',
  'msi-rtx-5070-ventus': 'G5070-12V2C',
  'msi-rtx-5070-ti-ventus': 'G507T-16V3C',
};
const apiOrigin = 'https://api.ingrammicro.com';
const lifetimeMs = 90 * 60 * 1000;
const inboundFreightAllowanceCents = 2500;
const acquisitionTaxReserve = 106;
const retailMarkup = 100 + pricingPolicy.defaultMarkupPercent;
const retailIncrementCents = 500;
const snapshotKey = 'ingram-us-gpu-v2';

export function gpuPricingSettings(context, env = process.env) {
  const production = context?.deploy?.published === true && context.deploy.context === 'production';
  const mode = production ? 'live' : 'sandbox';
  if (env.CUSTOM_BUILD_GPU_PRICING_MODE !== mode) return null;
  const clientId = env.INGRAM_CLIENT_ID?.trim();
  const clientSecret = env.INGRAM_CLIENT_SECRET?.trim();
  const customerNumber = env.INGRAM_CUSTOMER_NUMBER?.trim();
  if (!clientId || !clientSecret || !/^\d{2}-\d{6}$/.test(customerNumber ?? '')) return null;

  let mapping;
  try { mapping = JSON.parse(env.INGRAM_GPU_SKUS ?? '{}'); } catch { return null; }
  if (!mapping || typeof mapping !== 'object' || Array.isArray(mapping)) return null;
  const products = Object.entries(manufacturerParts).flatMap(([id, manufacturerPartNumber]) => {
    const code = mapping[id];
    return typeof code === 'string' && /^[a-z\d-]{1,20}$/i.test(code.trim())
      ? [{ id, manufacturerPartNumber, ingramPartNumber: code.trim().toUpperCase() }]
      : [];
  });
  if (!products.length || new Set(products.map(product => product.ingramPartNumber)).size !== products.length) return null;
  return { mode, clientId, clientSecret, customerNumber, products };
}

function amountInCents(value) {
  return Number.isFinite(value) && value >= 0 && value <= 100_000 ? Math.round(value * 100) : null;
}

function supplierFeeCents(fees) {
  if (fees == null) return 0;
  if (!Array.isArray(fees)) return null;
  let total = 0;
  for (const fee of fees) {
    const cents = fee?.currencyCode === 'USD' ? amountInCents(fee.amount) : null;
    if (cents === null) return null;
    total += cents;
  }
  return total;
}

function retailPrice(record) {
  if (record.productStatusCode === 'E' || record.productAuthorized !== true ||
    record.endUserInfoRequired === true || record.bundlePartIndicator === true ||
    record.uom !== 'EA' || record.availability?.available !== true ||
    !Number.isSafeInteger(record.availability.totalAvailability) || record.availability.totalAvailability < 1 ||
    record.pricing?.currencyCode !== 'USD') return null;
  const wholesale = amountInCents(record.pricing.customerPrice);
  const advertisedMinimum = amountInCents(record.pricing.mapPrice ?? 0);
  const fees = supplierFeeCents(record.serviceFees);
  if (!wholesale || advertisedMinimum === null || fees === null) return null;
  const estimatedLanded = Math.ceil((wholesale + fees + inboundFreightAllowanceCents) * acquisitionTaxReserve / 100);
  const estimate = Math.max(estimatedLanded * retailMarkup / 100, advertisedMinimum);
  return Math.ceil(estimate / retailIncrementCents) * retailIncrementCents;
}

function timestamp(now) {
  return { checkedAt: now.toISOString(), expiresAt: new Date(now.getTime() + lifetimeMs).toISOString() };
}

const partNumber = value => typeof value === 'string' ? value.trim().toUpperCase() : '';

async function fetchJson(url, init, fetchImpl) {
  const response = await fetchImpl(url, {
    ...init, method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(7500),
  });
  if (!response.ok) throw new Error('Supplier price request failed.');
  return response.json();
}

export async function refreshGpuPrices(settings, { fetchImpl = globalThis.fetch, now = new Date() } = {}) {
  const { clientId, clientSecret, customerNumber, products, mode } = settings;
  const token = await fetchJson(`${apiOrigin}/oauth/oauth20/token`, {
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: clientId, client_secret: clientSecret }),
  }, fetchImpl);
  if (typeof token?.token_type !== 'string' || token.token_type.toLowerCase() !== 'bearer' ||
    typeof token.access_token !== 'string' || !/^[A-Za-z\d._~+/=-]{8,8192}$/.test(token.access_token)) {
    throw new Error('Supplier authorization failed.');
  }
  const prefix = mode === 'sandbox' ? '/sandbox' : '';
  const available = await fetchJson(`${apiOrigin}${prefix}/resellers/v6/catalog/priceandavailability?includePricing=true&includeAvailability=true`, {
    headers: {
      Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${token.access_token}`,
      'IM-CustomerNumber': customerNumber, 'IM-CountryCode': 'US', 'IM-CorrelationID': randomUUID().replaceAll('-', ''),
    },
    body: JSON.stringify({ products: products.map(({ ingramPartNumber }) => ({ ingramPartNumber })) }),
  }, fetchImpl);
  if (!Array.isArray(available)) throw new Error('Unexpected supplier price response.');

  const { checkedAt, expiresAt } = timestamp(now);
  const prices = {};
  for (const { id, ingramPartNumber, manufacturerPartNumber } of products) {
    const match = available.filter(record => partNumber(record?.ingramPartNumber) === ingramPartNumber &&
      partNumber(record?.vendorPartNumber) === manufacturerPartNumber);
    const priceCents = match.length === 1 ? retailPrice(match[0]) : null;
    if (priceCents) prices[id] = { priceCents, checkedAt };
  }
  return { prices, expiresAt };
}

export function publicGpuPrices(snapshot, configuredProducts, now = new Date()) {
  const expiry = Date.parse(snapshot?.expiresAt);
  if (!Number.isFinite(expiry) || expiry <= now.getTime() || expiry - now.getTime() > lifetimeMs) return { prices: {} };
  const prices = {};
  for (const { id } of configuredProducts) {
    const quote = snapshot.prices?.[id];
    const checked = Date.parse(quote?.checkedAt);
    if (Number.isSafeInteger(quote?.priceCents) && quote.priceCents > 0 &&
      checked <= now.getTime() && checked === expiry - lifetimeMs) {
      prices[id] = { priceCents: quote.priceCents, checkedAt: new Date(checked).toISOString() };
    }
  }
  return { prices, ...(Object.keys(prices).length ? { expiresAt: new Date(expiry).toISOString() } : {}) };
}

function gpuPriceStore(mode) {
  const options = { name: 'builder-gpu-prices-v1', consistency: 'strong' };
  return mode === 'live' ? getStore(options) : getDeployStore(options);
}

export async function readGpuPrices(settings) {
  const entry = await gpuPriceStore(settings.mode).get(snapshotKey, { type: 'json' });
  if (entry?.skus !== JSON.stringify(settings.products)) return { prices: {} };
  return publicGpuPrices(entry.snapshot, settings.products);
}

export async function updateGpuPrices(settings, { store = gpuPriceStore(settings.mode), load = refreshGpuPrices } = {}) {
  const current = await store.getWithMetadata(snapshotKey, { type: 'json' });
  if (current && !current.etag) throw new Error('The price cache version is unavailable.');
  const condition = current ? { onlyIfMatch: current.etag } : { onlyIfNew: true };
  const skus = JSON.stringify(settings.products);
  let snapshot;
  try {
    snapshot = await load(settings);
  } catch (failure) {
    await store.setJSON(snapshotKey, { skus, snapshot: { prices: {} } }, condition);
    throw failure;
  }
  await store.setJSON(snapshotKey, { skus, snapshot }, condition);
}
