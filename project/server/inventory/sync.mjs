import { createPublicKey, generateKeyPairSync, sign } from 'node:crypto';
import { fetchEbay } from './ebay.mjs';
import { fetchCatalog } from './catalog.mjs';
import { cleanSource, isoTime, isId, lifetime, maxBytes, publicInventory, validateSnapshot } from './snapshot.mjs';

export const website = 'https://upgradegamingpcs.com';
const iso = date => new Date(date).toISOString();
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export class SetupError extends Error {}

export function newSettings() {
  const key = () => generateKeyPairSync('ed25519').privateKey.export({ format: 'pem', type: 'pkcs8' });
  return { production: key(), preview: key(), target: '', watch: false };
}
export const publicKey = key => createPublicKey(key).export({ type: 'spki', format: 'der' }).toString('base64');
export function destination(value) {
  if (value === '' || value === website || /^https:\/\/deploy-preview-\d+--website3-2\.netlify\.app$/.test(value)) return value;
  throw new SetupError('Choose the shop website or enter its Netlify Deploy Preview origin.');
}

export function readFacebook(row, now) {
  const id = row?.id ?? /^https:\/\/(?:www\.|m\.)?facebook\.com\/marketplace\/item\/(\d+)\/?(?:[?#].*)?$/.exec(row?.url)?.[1];
  if (!isId(id) || !['available', 'pending', 'sold', 'removed'].includes(row.status)) {
    throw new SetupError('Use a Facebook Marketplace item URL and a valid status.');
  }
  if (row.status !== 'available') return { id };
  if (typeof row.title !== 'string' || !row.title.trim() || row.title.length > 256 ||
    typeof row.price !== 'number' || !Number.isFinite(row.price) || row.price < 0 || row.price > 10000000 ||
    Math.abs(row.price * 100 - Math.round(row.price * 100)) > 0.00001) {
    throw new SetupError('Available items need a title and a USD price with up to two decimal places.');
  }
  return {
    id, title: row.title.trim(), price: money.format(row.price),
    url: 'https://www.facebook.com/marketplace/item/' + id + '/',
    ...(row.image ? { image: row.image } : {}), endsAt: iso(now + lifetime.facebook),
  };
}

function putSource(cache, source, items, now) {
  const entry = cleanSource({ source, items, checkedAt: iso(now), expiresAt: iso(now + lifetime[source]) }, now);
  if (Buffer.byteLength(JSON.stringify(entry)) > maxBytes - 1024) throw new SetupError('Inventory exceeds the site size limit.');
  cache.sources = [...cache.sources.filter(s => s.source !== source), entry];
}

export function editFacebook(cache, row, now = Date.now()) {
  const item = readFacebook(row, now);
  if (cache.managedFacebookIds.length >= 10000 && !cache.managedFacebookIds.includes(item.id)) {
    throw new SetupError('Facebook feed has too many distinct listings.');
  }
  const rows = cache.sources.find(s => s.source === 'facebook')?.items.filter(i => i.id !== item.id) ?? [];
  if (item.url) rows.push(item);
  putSource(cache, 'facebook', rows, now);
  cache.managedFacebookIds = [...new Set([...cache.managedFacebookIds, item.id])];
}

// An authorized external tool can replace this file with a complete export.
// A stale, truncated or duplicate export must never count as a fresh check.
export function importFacebook(cache, feed, now = Date.now()) {
  const checked = isoTime(feed.checkedAt);
  if (checked > now || checked <= now - lifetime.facebook || !Array.isArray(feed.items) ||
      feed.items.length !== feed.count || feed.complete !== true || feed.items.length > 10000) {
    throw new SetupError('Check the feed timestamp, completeness and row count.');
  }
  const old = cache.sources.find(s => s.source === 'facebook');
  if (old && checked <= Date.parse(old.checkedAt)) return;
  const rows = feed.items.map(item => readFacebook(item, checked));
  if (new Set(rows.map(item => item.id)).size !== rows.length) throw new SetupError('Duplicate Facebook item ID.');
  const ids = [...new Set([...cache.managedFacebookIds, ...rows.map(item => item.id)])];
  if (ids.length > 10000) throw new SetupError('Facebook feed has too many distinct listings.');
  putSource(cache, 'facebook', rows.filter(item => item.url), checked);
  cache.managedFacebookIds = ids;
}

export async function publish(cache, settings, now = Date.now(), fetchImpl = fetch) {
  const audience = destination(settings.target);
  if (!audience) return;
  const snapshot = validateSnapshot({ ...publicInventory(cache, now), issuedAt: iso(now), audience });
  const body = JSON.stringify(snapshot);
  if (Buffer.byteLength(body) > maxBytes) throw new SetupError('The inventory update exceeds 2 MiB.');
  const signature = sign(null, Buffer.from(body), audience === website ? settings.production : settings.preview);
  const response = await fetchImpl(audience + '/api/inventory', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20_000), body,
    headers: { 'Content-Type': 'application/json', 'X-Inventory-Signature': signature.toString('base64url') },
  });
  if (!response.ok) throw new SetupError('Website rejected the update (HTTP ' + response.status + '). Check the deployment and public key.');
  const receipt = await response.json();
  if (receipt?.accepted !== true || receipt.issuedAt !== snapshot.issuedAt) throw new SetupError('No valid receipt from the website.');
  cache.published = { at: receipt.issuedAt, target: audience };
}

export async function refresh(cache, settings, readFeed, adapters = { ebay: fetchEbay, catalog: fetchCatalog }, now = Date.now) {
  const issues = {};
  await Promise.all(['ebay', 'catalog'].map(async source => {
    if (!settings[source]) return;
    try {
      const checked = now();
      const items = await adapters[source](settings[source]);
      putSource(cache, source, items, checked);
    } catch {
      issues[source] = source === 'ebay' ? 'eBay refresh failed. Check seller access and connection.' :
        'Meta refresh failed. Check the catalog ID, access token and connection.';
    }
  }));
  if (settings.watch) {
    try { importFacebook(cache, await readFeed(), now()); }
    catch { issues.facebook = 'Could not import facebook.json. Check its format and timestamp.'; }
  }
  // A source outage cannot renew its previous TTL or block other sources.
  cache.sources = cache.sources.filter(entry => entry.source === 'facebook' || Date.parse(entry.expiresAt) > now());
  cache.issues = issues;
  cache.attemptedAt = iso(now());
}
