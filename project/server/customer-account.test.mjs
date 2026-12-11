import assert from 'node:assert/strict';
import test from 'node:test';
import { createCustomerAccountHandler } from './customer-account.mjs';
import { createCustomerIdentity } from './netlify-customer-identity.mjs';

const site = 'https://store.example.test';
const id = 'a'.repeat(24);
const otherId = 'b'.repeat(24);
const pendingId = 'c'.repeat(24);
const guestToken = 't'.repeat(43);
const session = 'eyJhbGciOi.eyJzdWIiOiI.c2lnbmF0dXJl';
const customer = { id: 'verified-person-a', email: 'buyer@example.test', name: 'Buyer' };

const request = (method, url = '/api/customer-account', body, headers = {}) => new Request(`${site}${url}`, {
  method,
  headers: { Origin: site, 'Content-Type': 'application/json', ...headers },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

const auth = { cookie: 'fixture=buyer' };
const unauthorized = { cookie: 'fixture=other' };
const sameEmailDifferentIdentity = { cookie: 'fixture=same-email' };

function fixture() {
  const order = {
    id, createdAt: '2026-12-06T12:30:00Z', updatedAt: '2026-12-07T13:15:00Z', status: 'ready',
    request: { name: 'Buyer', email: 'Buyer@Example.TEST', fulfillment: 'pickup' },
    quote: { totalCents: 109_900 }, depositPaidAt: '2026-12-07T11:00:00Z',
    accountLinkedAt: null, photos: [{ id: 'photo-1', name: 'Desktop', type: 'image/png' }],
  };
  const entries = new Map([
    [id, { order, etag: 'one' }],
    [otherId, { order: { ...order, id: otherId, customerAccountId: 'verified-person-b' }, etag: 'two' }],
    [pendingId, { order: { ...order, id: pendingId, status: 'deposit_paid', customerAccountId: customer.id }, etag: 'three' }],
  ]);
  const store = {
    getOrder: async id => entries.get(id),
    listCustomerOrders: async customerId => [...entries.values()].map(entry => entry.order).filter(order => order.customerAccountId === customerId),
    putOrder: async (order, etag) => {
      if (entries.get(order.id)?.etag !== etag) return false;
      entries.set(order.id, { order, etag: `${etag}-updated` });
      return true;
    },
    getPhoto: async () => new Uint8Array([137, 80, 78, 71]),
  };
  const identity = { getCustomer: async request => {
    const cookie = request.headers.get('cookie');
    if (cookie === auth.cookie) return customer;
    if (cookie === unauthorized.cookie) return { id: 'verified-person-b', email: 'someone@example.test', name: 'Someone' };
    if (cookie === sameEmailDifferentIdentity.cookie) return { ...customer, id: 'verified-person-c' };
    return null;
  } };
  const handle = createCustomerAccountHandler({
    store, identity, canClaimGuestOrder: (order, token) => token === guestToken && !order.guestLinkVersion,
    serializeOrder: order => ({ id: order.id, invoiceTotalCents: order.quote.totalCents, photos: order.status === 'ready' ? order.photos.map(({ id, name }) => ({ id, name })) : [] }),
    isStaff: user => user.id === customer.id,
  });
  return { handle, entries };
}

test('account scope is bound to verified subject and guest claims rotate the former link', async () => {
  const { handle, entries } = fixture();
  const query = `/api/customer-account?id=${id}`;
  const claim = { action: 'claim', id, token: guestToken };
  const profileResponse = await handle(request('GET', undefined, undefined, auth));
  assert.equal(profileResponse.headers.get('cache-control'), 'private, no-store');
  const before = await profileResponse.json();
  assert.equal(before.customer.id, customer.id);
  assert.equal(before.customer.staff, true);
  assert.deepEqual(before.orders.map(order => order.id), [pendingId]);
  assert.equal((await handle(request('GET', query, undefined, auth))).status, 404);
  assert.equal((await handle(request('POST', undefined, claim))).status, 401);
  assert.equal((await handle(request('POST', undefined, claim, unauthorized))).status, 404);
  assert.equal((await handle(request('POST', undefined, { ...claim, token: 'x'.repeat(43) }, auth))).status, 404);

  assert.deepEqual(await (await handle(request('POST', undefined, claim, auth))).json(), { ok: true, orderId: id });
  const linked = entries.get(id).order;
  assert.equal(linked.customerAccountId, customer.id);
  assert.match(linked.guestLinkVersion, /^[a-f\d-]{36}$/);
  assert.equal((await handle(request('POST', undefined, claim, auth))).status, 200);
  assert.equal((await handle(request('POST', undefined, claim, sameEmailDifferentIdentity))).status, 404);
  assert.equal((await handle(request('GET', query, undefined, sameEmailDifferentIdentity))).status, 404);
  assert.equal((await handle(request('GET', query, undefined, unauthorized))).status, 404);
  assert.equal((await handle(request('GET', query))).status, 401);
  const owned = await (await handle(request('GET', query, undefined, auth))).json();
  assert.deepEqual(owned.order, { id, invoiceTotalCents: 109_900, photos: [{ id: 'photo-1', name: 'Desktop' }] });
  const photo = await handle(request('GET', `${query}&photo=photo-1`, undefined, auth));
  assert.equal(photo.headers.get('content-type'), 'image/png');
  assert.equal(photo.headers.get('cross-origin-resource-policy'), 'same-origin');
  assert.deepEqual(new Uint8Array(await photo.arrayBuffer()), new Uint8Array([137, 80, 78, 71]));
  assert.equal((await handle(request('GET', `/api/customer-account?id=${pendingId}&photo=photo-1`, undefined, auth))).status, 404);
});

test('account writes require same-origin JSON and setup fails closed', async () => {
  const { handle } = fixture();
  const claim = { action: 'claim', id, token: guestToken };
  assert.equal((await handle(request('POST', undefined, claim, { ...auth, Origin: 'https://other.example.test' }))).status, 403);
  assert.equal((await handle(new Request(`${site}/api/customer-account`, { method: 'POST', body: JSON.stringify(claim) }))).status, 403);
  assert.equal((await handle(request('POST', undefined, claim, { ...auth, 'Content-Type': 'text/plain' }))).status, 415);
  assert.equal((await handle(request('POST', undefined, { ...claim, big: 'x'.repeat(5000) }, auth))).status, 413);
  const disabled = createCustomerAccountHandler({ store: null, identity: null });
  assert.deepEqual(await (await disabled(request('GET'))).json(), { available: false, customer: null, orders: [] });
  assert.equal((await disabled(request('POST', undefined, claim))).status, 503);
});

test('storefront order history verifies the existing Identity session and leaves sign-in to the storefront', async () => {
  let confirmedAt = '2026-12-01T12:00:00Z';
  let autoConfirm = false;
  let calls = 0;
  const provider = createCustomerIdentity({
    baseUrl: `${site}/.netlify/identity`,
    fetchImpl: async (url, options) => {
      calls += 1;
      const pathname = new URL(url).pathname;
      assert.equal(options.redirect, 'error');
      assert.equal(options.cache, 'no-store');
      if (pathname.endsWith('/settings')) return Response.json({ autoconfirm: autoConfirm });
      assert.equal(pathname, '/.netlify/identity/user');
      assert.equal(options.headers.Authorization, `Bearer ${session}`);
      return Response.json({ id: customer.id, email: customer.email.toUpperCase(), confirmed_at: confirmedAt, user_metadata: { name: ' Buyer ', staff: true } });
    },
  });
  const handle = createCustomerAccountHandler({
    store: { listCustomerOrders: async subject => { assert.equal(subject, customer.id); return []; } },
    identity: provider,
  });
  const cookie = { cookie: `nf_jwt=${session}` };
  const response = await handle(request('GET', undefined, undefined, cookie));
  assert.deepEqual(await response.json(), { available: true, customer: { ...customer, staff: false }, orders: [] });
  assert.equal(response.headers.get('set-cookie'), null);
  assert.equal(calls, 2);
  assert.equal((await (await handle(request('GET', undefined, undefined, { cookie: `unrelated=${session}` }))).json()).customer, null);
  assert.equal((await (await handle(request('GET', undefined, undefined, { cookie: 'nf_jwt=%ZZ' }))).json()).customer, null);
  for (const action of ['signIn', 'signUp', 'recover', 'confirm', 'resetPassword', 'signOut']) {
    assert.equal((await handle(request('POST', undefined, { action }, cookie))).status, 400);
  }
  assert.equal(calls, 2);

  confirmedAt = null;
  assert.equal((await (await handle(request('GET', undefined, undefined, cookie))).json()).customer, null);
  autoConfirm = true;
  assert.equal((await handle(request('GET', undefined, undefined, cookie))).status, 503);
  assert.equal(createCustomerIdentity({ baseUrl: 'http://identity.example.test/.netlify/identity' }), null);
});

test('storefront sign-in supports intake only with Google enabled and email confirmation required', async () => {
  let settings = { autoconfirm: false, external: { google: true } };
  let status = 200;
  const provider = createCustomerIdentity({
    baseUrl: `${site}/.netlify/identity`,
    fetchImpl: async (url, options) => {
      assert.equal(url, `${site}/.netlify/identity/settings`);
      assert.equal(options.headers.Authorization, undefined);
      return Response.json(settings, { status });
    },
  });
  assert.equal(await provider.supportsStorefrontSignIn(), true);
  settings.external.google = false;
  assert.equal(await provider.supportsStorefrontSignIn(), false);
  settings.autoconfirm = true;
  await assert.rejects(provider.supportsStorefrontSignIn(), { status: 503 });
  status = 404;
  await assert.rejects(provider.supportsStorefrontSignIn(), { status: 503 });
});
