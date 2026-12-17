import { randomUUID } from 'node:crypto';
import { SaxesParser } from 'saxes';

const namespace = 'urn:ebay:apis:eBLBaseComponents';
const pageSize = 200;
const incomplete = 'eBay returned incomplete or inconsistent listing data. Retry the sync.';

// Neither remote error bodies nor thrown HTTP/parser messages are safe to log.
async function post(fetchImpl, path, headers, body, limit, deadline) {
  const signal = AbortSignal.any([deadline, AbortSignal.timeout(20_000)]);
  const operation = path === '/ws/api.dll' ? 'listing request' : 'token refresh';
  let response;
  try {
    response = await fetchImpl(`https://api.ebay.com${path}`, {
      method: 'POST', redirect: 'error', headers, body, signal,
    });
    if (response.ok && !response.redirected) {
      const chunks = [];
      let size = 0;
      for await (const chunk of response.body) {
        size += chunk.byteLength;
        if (size > limit) throw new Error();
        chunks.push(chunk);
      }
      return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
    }
    await response.body?.cancel();
  } catch (error) {
    if (signal.aborted || error?.name === 'TimeoutError') throw new Error(`eBay ${operation} timed out.`);
    throw new Error(`eBay ${operation} failed. Check the connection and retry.`);
  }
  if ([400, 401, 403].includes(response.status)) {
    throw new Error(`eBay rejected the ${operation}. Check production keys and renew seller authorization.`);
  }
  if (response.status === 429) throw new Error('eBay rate limit reached. Retry later.');
  throw new Error(`eBay ${operation} failed (HTTP ${response.status}).`);
}

async function refreshAccess({ clientId, clientSecret, refreshToken }, fetchImpl, deadline) {
  if (![clientId, clientSecret, refreshToken].every(value => typeof value === 'string' && /^[!-~]+$/.test(value))) {
    throw new Error('Set the eBay production client ID, client secret and seller refresh token.');
  }
  const body = await post(fetchImpl, '/identity/v1/oauth2/token', {
    Authorization: 'Basic ' + Buffer.from(`${clientId}:${clientSecret}`).toString('base64'),
    'Content-Type': 'application/x-www-form-urlencoded',
  }, new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken }).toString(), 64 * 1024, deadline);
  try {
    const token = JSON.parse(body).access_token;
    if (typeof token === 'string' && /^[!-~]+$/.test(token)) return token;
  } catch {
    // A JSON syntax error can include a fragment of the token.
  }
  throw new Error('eBay returned an invalid access token. Renew seller authorization.');
}

function readPage(xml) {
  const stack = [{ text: '', children: Object.create(null) }];
  let nodes = 0;
  const parser = new SaxesParser({ xmlns: true });
  parser.on('doctype', () => { throw new Error(); });
  parser.on('opentag', tag => {
    if (tag.uri !== namespace || stack.length > 40 || ++nodes > 250_000) throw new Error();
    const node = { text: '', currency: tag.attributes.currencyID?.value, children: Object.create(null) };
    (stack.at(-1).children[tag.local] ??= []).push(node);
    stack.push(node);
  });
  const append = text => { stack.at(-1).text += text; };
  parser.on('text', append);
  parser.on('cdata', append);
  parser.on('closetag', () => stack.pop());
  try {
    parser.write(xml).close();
  } catch {
    throw new Error('eBay returned invalid listing XML.');
  }
  const response = child(stack[0], 'GetMyeBaySellingResponse');
  if (!response) throw new Error(incomplete);
  if (field(response, 'Ack') !== 'Success' || response.children.Errors) {
    const code = field(response.children.Errors?.[0], 'ErrorCode');
    const detail = /^\d{1,8}$/.test(code) ? ` (code ${code})` : '';
    throw new Error(`eBay did not confirm a successful listing request${detail}. Check seller access and retry.`);
  }
  return response;
}

function child(parent, name) {
  const matches = parent?.children[name];
  if (matches?.length > 1) throw new Error(incomplete);
  return matches?.[0];
}

function field(parent, name) {
  return child(parent, name)?.text.trim();
}

function count(value) {
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) throw new Error(incomplete);
  return Number(value);
}

function inStock(item) {
  const available = field(item, 'QuantityAvailable');
  if (available !== undefined) return count(available) > 0;
  const sold = field(child(item, 'SellingStatus'), 'QuantitySold');
  return count(field(item, 'Quantity')) > count(sold ?? '0');
}

function displayPrice(items) {
  const prices = items.map(item => child(child(item, 'SellingStatus'), 'CurrentPrice') ?? child(item, 'StartPrice'));
  const currency = prices[0]?.currency;
  if (!/^[A-Z]{3}$/.test(currency) || prices.some(price => price?.currency !== currency ||
    !/^\d+(?:\.\d+)?$/.test(price.text.trim()) || !Number.isFinite(Number(price.text)))) return;
  const values = prices.map(price => Number(price.text));
  const from = new Set(values).size > 1 ? 'From ' : '';
  return from + new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(Math.min(...values));
}

// ActiveList normally reports an ISO duration relative to eBay's response timestamp.
function expiration(item, timestamp) {
  const end = field(child(item, 'ListingDetails'), 'EndTime');
  const left = field(item, 'TimeLeft');
  if (end === undefined && left === undefined) return;
  let time = Date.parse(end);
  if (left !== undefined) {
    const parts = /^P(?:0Y)?(?:0M)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(left);
    if (!parts || !parts.slice(1).some(Boolean)) throw new Error(incomplete);
    const [, days = 0, hours = 0, minutes = 0, seconds = 0] = parts;
    const remaining = days * 86400000 + hours * 3600000 + minutes * 60000 + seconds * 1000;
    if (!remaining) return null;
    time = Date.parse(timestamp) + remaining;
  }
  if (!Number.isFinite(new Date(time).getTime())) throw new Error(incomplete);
  return new Date(time).toISOString();
}

function listing(item, id, timestamp) {
  const hidden = field(item, 'HideFromSearch') ?? 'false';
  if (['1', 'true'].includes(hidden) || field(item, 'ReasonHideFromSearch')) return;
  if (!['0', 'false'].includes(hidden)) throw new Error(incomplete);
  const title = field(item, 'Title');
  if (title === id) return; // eBay substitutes the item ID when a listing is on hold.
  const variations = child(item, 'Variations')?.children.Variation;
  if (variations && field(item, 'QuantityAvailable') !== undefined && !inStock(item)) return;
  const available = (variations ?? [item]).filter(inStock);
  if (!available.length) return;
  const type = field(item, 'ListingType');
  if (!title || !type) throw new Error(incomplete);
  const endsAt = expiration(item, timestamp);
  if (endsAt === null || (endsAt && Date.parse(endsAt) <= Date.now())) return;
  const result = { id, title, url: `https://www.ebay.com/itm/${id}` };
  if (endsAt) result.endsAt = endsAt;
  if (['Chinese', 'Auction', 'Dutch'].includes(type)) result.auction = true;
  const price = displayPrice(available);
  if (price) result.price = price;
  const gallery = field(child(item, 'PictureDetails'), 'GalleryURL');
  if (gallery && URL.canParse(gallery)) {
    const url = new URL(gallery);
    if (url.protocol === 'https:' && url.hostname.endsWith('.ebayimg.com') &&
      url.href.length <= 2048 && !url.searchParams.has('access_token') &&
      !url.username && !url.password && !url.port) result.image = url.href;
  }
  return result;
}

// GetMyeBaySelling includes listings created in eBay's UI as well as by API.
// Count every raw row before filtering so a failed page cannot look like a sale.
export async function fetchEbay(credentials, fetchImpl = fetch) {
  const deadline = AbortSignal.timeout(60_000);
  const token = await refreshAccess(credentials ?? {}, fetchImpl, deadline);
  const listings = [];
  const ids = new Set();
  let pages = 1;
  let total;
  for (let page = 1; page <= pages; page++) {
    const message = randomUUID();
    const xml = await post(fetchImpl, '/ws/api.dll', {
      'Content-Type': 'text/xml;charset=UTF-8',
      'X-EBAY-API-IAF-TOKEN': token,
      'X-EBAY-API-CALL-NAME': 'GetMyeBaySelling',
      'X-EBAY-API-SITEID': '0',
      'X-EBAY-API-COMPATIBILITY-LEVEL': '1477',
    }, `<GetMyeBaySellingRequest xmlns="${namespace}">
      <MessageID>${message}</MessageID>
      <ActiveList><Include>true</Include><IncludeNotes>false</IncludeNotes>
      <Pagination><EntriesPerPage>${pageSize}</EntriesPerPage><PageNumber>${page}</PageNumber></Pagination>
      <Sort>TimeLeft</Sort></ActiveList>
    </GetMyeBaySellingRequest>`, 16 * 1024 * 1024, deadline);
    const response = readPage(xml);
    const correlation = field(response, 'CorrelationID');
    if (correlation !== undefined && correlation !== message) throw new Error(incomplete);
    const timestamp = field(response, 'Timestamp');
    const active = child(response, 'ActiveList');
    // eBay may omit ActiveList when the seller has no active items.
    if (!active && page === 1 && correlation === message && Number.isFinite(Date.parse(timestamp))) return [];
    const pagination = child(active, 'PaginationResult');
    const pageCount = count(field(pagination, 'TotalNumberOfPages'));
    const entries = count(field(pagination, 'TotalNumberOfEntries'));
    const items = child(active, 'ItemArray')?.children.Item ?? [];
    if (entries >= 25000 || pageCount > 125) throw new Error('eBay active listings exceed the supported snapshot size.');
    if (page === 1) {
      total = entries;
      pages = pageCount;
    }
    if (pageCount !== pages || total !== entries || pages > total || total > pages * pageSize ||
      items.length > pageSize || (total && !items.length)) throw new Error(incomplete);
    for (const item of items) {
      const id = field(item, 'ItemID');
      if (!/^\d{1,20}$/.test(id) || ids.has(id)) throw new Error(incomplete);
      ids.add(id);
      const record = listing(item, id, timestamp);
      if (record) listings.push(record);
    }
  }
  if (ids.size !== total) throw new Error(incomplete);
  return listings;
}
