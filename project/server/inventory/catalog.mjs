// This edge reads the business's product catalog. Personal Marketplace listings
// are a separate product and cannot be inferred from a catalog item ID.
const fields = 'id,name,url,image_url,price,currency,availability,visibility,inventory,review_status';
const incomplete = 'Meta returned an incomplete product catalog. Keep the previous listings.';
const maxPages = 100;
const pageSize = 100;
const unavailable = new Set([
  'out of stock', 'preorder', 'available for order', 'discontinued', 'pending', 'mark_as_sold', 'mark_as_expired',
]);

function publicUrl(value) {
  if (typeof value !== 'string' || value.length > 2048 || !/^https:\/\//i.test(value) || !URL.canParse(value)) return;
  const url = new URL(value);
  if (url.username || url.password || url.href.length > 2048 || url.searchParams.has('access_token')) return;
  return url.href;
}

function displayPrice(price, currency) {
  // Graph reads provide a display string. Avoid guessing the units of a bare
  // integer, since the separate catalog write API uses minor units.
  if (typeof price !== 'string') return;
  const value = price.trim();
  if (!value || value.length > 64 || !/\d/.test(value)) return;
  if (/^[\p{Sc}\dA-Z.,'\s]+$/u.test(value) && /\p{Sc}|[A-Z]{3}/u.test(value)) return value;
  if (/^\d{1,12}\.\d{1,3}$/.test(value) && typeof currency === 'string' && /^[A-Z]{3}$/.test(currency)) {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(Number(value));
  }
}

function listing(item) {
  if (item.visibility === 'staging' || unavailable.has(item.availability) ||
      ['pending', 'rejected'].includes(item.review_status)) return;
  if (item.visibility !== 'published' || item.availability !== 'in stock') throw new Error(incomplete);
  if (item.inventory != null) {
    if (!Number.isSafeInteger(item.inventory)) throw new Error(incomplete);
    if (item.inventory <= 0) return;
  }

  const url = publicUrl(item.url);
  if (!url || typeof item.name !== 'string' || !item.name.trim()) {
    throw new Error('A published Meta product needs a title and a public HTTPS link.');
  }
  const title = item.name.trim().slice(0, 256).replace(/[\uD800-\uDBFF]$/, '');
  const result = { id: item.id, title, url };
  const image = publicUrl(item.image_url);
  const price = displayPrice(item.price, item.currency);
  if (image) result.image = image;
  if (price) result.price = price;
  return result;
}

async function readPage(endpoint, accessToken, fetchImpl, signal) {
  let response;
  let page;
  try {
    response = await fetchImpl(endpoint.href, {
      headers: { Authorization: `Bearer ${accessToken}` },
      redirect: 'error',
      signal,
    });
    if (response.redirected) throw new Error();
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.byteLength;
      if (size > 4 * 1024 * 1024) throw new Error();
      chunks.push(chunk);
    }
    page = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  } catch (error) {
    // Transport errors and Graph messages can contain sensitive request data.
    if (signal.aborted || error?.name === 'TimeoutError') throw new Error('Meta catalog request timed out.');
    throw new Error('Meta catalog request failed. Check the connection and try again.');
  }
  if (!response.ok || page?.error) {
    if ([401, 403].includes(response.status) || [10, 190, 200].includes(page?.error?.code)) {
      throw new Error('Check the Meta access token and catalog permissions.');
    }
    if (response.status === 429 || page?.error?.code === 80009) throw new Error('Meta catalog rate limit reached.');
    throw new Error('Meta rejected the request. Check the catalog ID and access token.');
  }
  if (!Array.isArray(page?.data)) throw new Error(incomplete);
  return page;
}

export async function fetchCatalog({ catalogId, accessToken } = {}, fetchImpl = fetch) {
  if (typeof catalogId !== 'string' || !/^\d{1,64}$/.test(catalogId) ||
      typeof accessToken !== 'string' || !/^[!-~]+$/.test(accessToken)) {
    throw new Error('Set the numeric Meta catalog ID and access token.');
  }
  const endpoint = new URL(`https://graph.facebook.com/v27.0/${catalogId}/products`);
  endpoint.searchParams.set('fields', fields);
  endpoint.searchParams.set('limit', String(pageSize));
  endpoint.searchParams.set('summary', 'total_count');
  const ids = new Set();
  const cursors = new Set();
  const listings = [];
  const deadline = AbortSignal.timeout(60_000);
  let total;
  for (let index = 0; index < maxPages; index++) {
    const signal = AbortSignal.any([deadline, AbortSignal.timeout(15_000)]);
    const { data, paging, summary } = await readPage(endpoint, accessToken, fetchImpl, signal);
    // Count all Graph rows, including unavailable ones, before publishing.
    if (index === 0) total = summary?.total_count;
    if (!Number.isSafeInteger(total) || total < 0 || total > maxPages * pageSize ||
        (summary != null && total !== summary.total_count) || data.length > pageSize ||
        ids.size + data.length > total) throw new Error(incomplete);
    for (const item of data) {
      if (typeof item?.id !== 'string' || !/^\d{1,64}$/.test(item.id) || ids.has(item.id)) throw new Error(incomplete);
      ids.add(item.id);
      const result = listing(item);
      if (result) listings.push(result);
    }
    if (paging != null && (typeof paging !== 'object' || Array.isArray(paging))) throw new Error(incomplete);
    if (paging?.next == null) {
      if (ids.size !== total) throw new Error(incomplete);
      return listings;
    }

    // A next link can contain an access token. Rebuild each request at the
    // original endpoint using only the continuation cursor.
    const after = paging.cursors?.after;
    if (typeof paging.next !== 'string' || !paging.next || typeof after !== 'string' ||
        !after || cursors.has(after)) throw new Error(incomplete);
    cursors.add(after);
    endpoint.searchParams.set('after', after);
  }
  throw new Error('Meta catalog exceeded the pagination limit.');
}
