import { randomUUID } from 'node:crypto';
import { CustomerIdentityError, normalizeCustomerEmail } from './netlify-customer-identity.mjs';

const orderIdPattern = /^[a-f\d]{24}$/;
const guestTokenPattern = /^[A-Za-z0-9_-]{43}$/;
const supportedPhotos = new Set(['image/jpeg', 'image/png', 'image/webp']);
const bodyLimitBytes = 4096;
const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'X-Robots-Tag': 'noindex, nofollow',
  Vary: 'Cookie',
};

function fail(status, message) {
  throw new CustomerIdentityError(status, message);
}

function json(data, status = 200) {
  return Response.json(data, { status, headers: privateHeaders });
}

function sameOrigin(request) {
  return request.headers.get('origin') === new URL(request.url).origin &&
    !['cross-site', 'same-site'].includes(request.headers.get('sec-fetch-site'));
}

async function readBody(request) {
  if (!sameOrigin(request)) fail(403, 'Submit this request from the Upgrade Gaming PCs website.');
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    fail(415, 'Send a JSON request.');
  }
  if (!request.body || Number(request.headers.get('content-length')) > bodyLimitBytes) fail(413, 'The account request is too large or empty.');
  const reader = request.body.getReader();
  const chunks = [];
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.length;
    if (bytes > bodyLimitBytes) {
      await reader.cancel();
      fail(413, 'The account request is too large.');
    }
    chunks.push(value);
  }

  let body;
  try { body = JSON.parse(Buffer.concat(chunks, bytes).toString('utf8')); } catch { fail(400, 'Send a valid account request.'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail(400, 'Send a valid account request.');
  return body;
}

function summarize(order) {
  return {
    id: order.id,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    status: order.status,
    fulfillment: order.request.fulfillment,
    ...(order.quote ? { totalCents: order.quote.totalCents } : {}),
    ...(order.depositPaidAt ? { depositPaidAt: order.depositPaidAt } : {}),
    ...(order.balancePaidAt ? { balancePaidAt: order.balancePaidAt } : {}),
  };
}

export function createCustomerAccountHandler({ store, identity, canClaimGuestOrder, serializeOrder, isStaff = () => false, clock = () => new Date() }) {
  async function claim(request, body) {
    const customer = await identity.getCustomer(request);
    if (!customer) fail(401, 'Sign in with your confirmed order email to save this order.');
    if (typeof body.id !== 'string' || !orderIdPattern.test(body.id) ||
      typeof body.token !== 'string' || !guestTokenPattern.test(body.token)) fail(400, 'Paste the private order link the shop gave you.');

    const entry = await store.getOrder(body.id);
    const order = entry?.order;
    const now = clock();
    if (order?.customerAccountId === customer.id) return json({ ok: true, orderId: order.id });
    if (!order || order.customerAccountId ||
      normalizeCustomerEmail(order.request.email) !== normalizeCustomerEmail(customer.email) ||
      !canClaimGuestOrder(order, body.token, now)) {
      fail(404, 'This private link could not be saved. Check the link and the email you used for the order.');
    }
    const linked = { ...order, customerAccountId: customer.id, accountLinkedAt: now.toISOString(), guestLinkVersion: randomUUID() };
    if (!await store.putOrder(linked, entry.etag, { indexCustomer: true })) {
      const current = await store.getOrder(body.id);
      if (current?.order.customerAccountId !== customer.id) fail(409, 'This order changed. Refresh the account and try again.');
    }
    return json({ ok: true, orderId: order.id });
  }

  async function read(request) {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!identity) {
      if (id) fail(503, 'Customer accounts are being set up.');
      return json({ available: false, customer: null, orders: [] });
    }
    const customer = await identity.getCustomer(request);
    if (!id) {
      const orders = customer ? (await store.listCustomerOrders(customer.id))
        .filter(order => order.customerAccountId === customer.id).map(summarize)
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt)) : [];
      const profile = customer ? { id: customer.id, email: customer.email, name: customer.name, staff: isStaff(customer) } : null;
      return json({ available: true, customer: profile, orders });
    }
    if (!customer) fail(401, 'Sign in to see this order.');
    const order = orderIdPattern.test(id) ? (await store.getOrder(id))?.order : null;
    if (!order || order.customerAccountId !== customer.id) fail(404, 'This order could not be found.');
    const projection = serializeOrder(order);
    const photoId = searchParams.get('photo');
    if (!photoId) return json({ order: projection });

    const photo = projection.photos?.some(item => item.id === photoId) && order.photos?.find(item => item.id === photoId);
    if (!photo || !supportedPhotos.has(photo.type)) fail(404, 'This photo is unavailable.');
    const data = await store.getPhoto(id, photoId);
    if (!data) fail(404, 'This photo is unavailable.');
    return new Response(data, { headers: { ...privateHeaders, 'Content-Type': photo.type } });
  }

  return async request => {
    try {
      if (['cross-site', 'same-site'].includes(request.headers.get('sec-fetch-site'))) {
        fail(403, 'Open this account from the Upgrade Gaming PCs website.');
      }
      if (request.method === 'GET') return await read(request);
      if (request.method !== 'POST') {
        return Response.json({ error: 'This request method is unavailable.' }, { status: 405, headers: { ...privateHeaders, Allow: 'GET, POST' } });
      }
      const body = await readBody(request);
      if (!identity) fail(503, 'Customer accounts are being set up.');
      if (body.action !== 'claim') fail(400, 'Use the storefront account page to manage your sign-in.');
      return await claim(request, body);
    } catch (error) {
      if (error instanceof CustomerIdentityError) return json({ error: error.message }, error.status);
      console.error('Customer account request failed:', error?.name);
      return json({ error: 'The account service could not complete this request. Please try again.' }, 500);
    }
  };
}
