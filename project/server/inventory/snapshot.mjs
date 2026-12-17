// Everything going to Netlify passes this public-field allowlist on both sides.
export const minute = 60_000;
export const lifetime = { ebay: 90 * minute, catalog: 90 * minute, facebook: 7 * 24 * 60 * minute };
export const maxBytes = 2 * 1024 * 1024;

function expect(value) {
  if (!value) throw new Error('Invalid inventory snapshot.');
}
export function isId(value) {
  return typeof value === 'string' && /^[1-9]\d{0,63}$/.test(value);
}
export function isoTime(value) {
  expect(typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value);
  return Date.parse(value);
}

function cleanText(value, max) {
  expect(typeof value === 'string' && value.trim() && value.length <= max && !/[\u0000-\u001f\u007f]/.test(value));
  return value.trim();
}

function publicLink(value) {
  expect(typeof value === 'string' && value.length <= 2048 && value.startsWith('https://') && URL.canParse(value));
  const url = new URL(value);
  expect(!url.username && !url.password && !url.port && !url.searchParams.has('access_token') && url.href.length <= 2048);
  return url;
}

function cleanItem(source, item) {
  expect(isId(item?.id));
  const { id } = item;
  const url = publicLink(item.url);
  if (source === 'ebay') expect(url.href === 'https://www.ebay.com/itm/' + id);
  if (source === 'facebook') expect(url.href === 'https://www.facebook.com/marketplace/item/' + id + '/');
  const result = { id, url: url.href, title: cleanText(item.title, 256) };
  if (item.price != null) result.price = cleanText(item.price, 64);
  if (item.auction === true && source === 'ebay') result.auction = true;
  if (item.endsAt != null) {
    isoTime(item.endsAt);
    result.endsAt = item.endsAt;
  }
  if (item.image) {
    const image = publicLink(item.image);
    if (/\.(ebayimg\.com|fbcdn\.net|fbsbx\.com|cdninstagram\.com)$/.test(image.hostname)
      || /^(www\.)?upgradegamingpcs\.com$/.test(image.hostname)) result.image = image.href;
  }
  return result;
}

export function cleanSource({ source, checkedAt, expiresAt, items }, issued = Date.now()) {
  expect(Object.hasOwn(lifetime, source) && typeof source === 'string');
  const start = isoTime(checkedAt), stop = isoTime(expiresAt);
  expect(start <= issued && stop > start && stop - start <= lifetime[source]);
  expect(Array.isArray(items) && items.length <= 10000);
  const seen = new Set();
  return {
    source, checkedAt, expiresAt,
    items: items.map(item => {
      const clean = cleanItem(source, item);
      expect(!seen.has(clean.id));
      seen.add(clean.id);
      return clean;
    }),
  };
}

export function validateSnapshot({ issuedAt, audience, sources, managedFacebookIds }) {
  const issued = isoTime(issuedAt);
  expect(publicLink(audience).origin === audience);
  expect(Array.isArray(sources) && sources.length <= 3 && new Set(sources.map(entry => entry.source)).size === sources.length);
  expect(Array.isArray(managedFacebookIds) && managedFacebookIds.length <= 10000 && managedFacebookIds.every(isId));
  const ids = new Set(managedFacebookIds);
  expect(ids.size === managedFacebookIds.length);
  const clean = sources.map(source => cleanSource(source, issued));
  expect(clean.find(s => s.source === 'facebook')?.items.every(item => ids.has(item.id)) ?? true);
  return { issuedAt, audience, sources: clean, managedFacebookIds };
}

// Sold/expired IDs must stay managed so an older CMS record cannot reappear.
export function publicInventory(snapshot, now = Date.now()) {
  return {
    managedFacebookIds: snapshot?.managedFacebookIds ?? [],
    sources: (snapshot?.sources ?? []).filter(s => Date.parse(s.expiresAt) > now)
      .map(s => ({ ...s, items: s.items.filter(i => !i.endsAt || Date.parse(i.endsAt) > now) })),
  };
}
