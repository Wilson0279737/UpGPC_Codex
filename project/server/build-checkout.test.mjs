import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import terms from '../shared/custom-build-terms.json' with { type: 'json' };
import { createCheckoutHandler } from './build-checkout.mjs';
import { checkoutSettings } from './checkout-providers.mjs';
import { createBuildHandler, createMemoryBuildStore } from './custom-build.mjs';

const origin = 'https://store.example.test';
const adminKey = 'test-only-checkout-admin-key';
const accessSecret = 'test-only-checkout-access-secret';
const buyerEmail = 'buyer@example.test';
const time = '2026-12-07T16:00:00.000Z';
const manualLink = 'https://pay.ipospays.com/payment?t=example-per-order-link';
const photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2CYAAAAASUVORK5CYII=';

test('deployment context, checkout origin and provider credentials must agree', () => {
  const preview = { deploy: { published: false, context: 'deploy-preview' } };
  const production = { deploy: { published: true, context: 'production' } };
  const env = {
    CUSTOM_BUILD_CHECKOUT_MODE: 'test', CUSTOM_BUILD_CHECKOUT_ORIGIN: origin, STRIPE_SECRET_KEY: 'rk_test_fake',
    STRIPE_CHECKOUT_WEBHOOK_SECRET: 'whsec_fake', PAYPAL_MODE: 'sandbox', PAYPAL_CLIENT_ID: 'fake',
    PAYPAL_CLIENT_SECRET: 'fake', PAYPAL_MERCHANT_ID: 'FAKEMERCHANT1',
  };
  assert.deepEqual(Object.keys(checkoutSettings(preview, env).providers), ['stripe']);
  assert.deepEqual(Object.keys(checkoutSettings(preview, { ...env, PAYPAL_CHECKOUT_WEBHOOK_ID: 'test123' }).providers), ['stripe', 'paypal']);
  assert.deepEqual(checkoutSettings(production, env).providers, {});
  assert.deepEqual(checkoutSettings(preview, { ...env, STRIPE_SECRET_KEY: 'sk_live_fake' }).providers, {});
  assert.equal(checkoutSettings(preview, { ...env, CUSTOM_BUILD_CHECKOUT_ORIGIN: `${origin}/custom-build` }).origin, null);
});

function fixture() {
  const createCalls = [];
  const settleCalls = [];
  const results = new Map();
  const store = createMemoryBuildStore();
  let currentTime = time;
  const clock = () => new Date(currentTime);
  const setTime = value => { currentTime = value; };
  const getCustomer = async request => {
    const id = request.headers.get('x-test-customer');
    return id ? { id, email: buyerEmail } : null;
  };
  const provider = methods => ({
    methods,
    ...(methods.includes('card-wallet') ? { minimumDepositWindowMs: 32 * 60 * 1000 } : {}),
    async create(input) {
      createCalls.push(input);
      return { reference: `processor-${input.attemptId}`, url: `https://payment.example.test/${input.attemptId}` };
    },
    async settle(input) {
      settleCalls.push(input);
      return results.get(input.reference) ?? { status: 'pending' };
    },
    ...(methods.includes('card-wallet') ? { async cancel(input) { return results.get(input.reference) ?? { status: 'retry' }; } } : {}),
    async webhook(request) {
      if (request.headers.get('x-test-webhook') !== 'verified') throw Object.assign(new Error('Invalid test event'), { status: 400 });
      return request.json();
    },
  });
  const build = createBuildHandler({ store, clock, adminKey, accessSecret, managedCheckout: true,
    paymentHosts: ['pay.ipospays.com'], getVerifiedCustomer: getCustomer });
  const checkout = createCheckoutHandler({ store, clock, origin, accessSecret, getCustomer,
    providers: { stripe: provider(['card-wallet', 'cash-app']), paypal: provider(['paypal']) } });

  function call(handler, path, { method = 'GET', body, id, token, customer, headers = {} } = {}) {
    const url = new URL(path, origin);
    if (id) url.searchParams.set('id', id);
    return handler(new Request(url, { method, headers: {
      Origin: origin,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(customer ? { 'x-test-customer': customer } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers,
    }, ...(body ? { body: JSON.stringify(body) } : {}) }));
  }

  const buildCall = options => call(build, '/api/custom-build', options);
  const checkoutCall = options => call(checkout, '/api/build-checkout', options);
  const admin = (id, body) => buildCall({ method: 'PATCH', body, id, token: adminKey });
  const submitCheckout = (access, body, headers) => checkoutCall({ ...access, method: 'POST', body, headers });
  const webhook = (processor, body, headers) => call(checkout, `/api/build-checkout/webhooks/${processor}`, { method: 'POST', body, headers });

  async function acceptOrder({ customer, depositLink, fulfillment = 'pickup' } = {}) {
    const request = { requestId: randomUUID(), name: 'Test Customer', email: buyerEmail, fulfillment,
      ...(fulfillment === 'shipping' ? { country: 'US', postalCode: '48473' } : {}),
      allowTestedParts: true, parts: [{ category: 'gpu', model: 'Test GPU', specialOrder: true }] };
    const submitted = await buildCall({ method: 'POST', body: request, customer });
    assert.equal(submitted.status, 201);
    const { orderId: id, accessToken: token } = await submitted.json();
    const published = await admin(id, { action: 'quote', quote: {
      costsVerified: true,
      parts: [{ category: 'gpu', model: 'Test GPU', condition: 'tested-used', priceCents: 120_000, landedCostCents: 110_000, costEvidence: 'Stock GPU-123' }],
      costBudget: { shippingCostCents: fulfillment === 'shipping' ? 4000 : 0, otherCostCents: 10_000, paymentFeeReserveCents: 8000 },
      shippingCents: fulfillment === 'shipping' ? 4500 : 0, taxCents: 2500, depositCents: 40_000, expiresOn: '2026-12-08', readyBy: '2026-12-14',
    } });
    assert.equal(published.status, 200);
    const { order } = await published.json();
    const access = { id, token, customer };
    const accepted = await buildCall({ ...access, method: 'PATCH', body: { action: 'accept', termsAccepted: true,
      termsVersion: terms.version, quoteVersion: order.quote.version } });
    assert.equal(accepted.status, 200);
    if (depositLink) assert.equal((await admin(id, { action: 'depositLink', url: depositLink, depositLinkExpiresOnTime: true })).status, 200);
    return access;
  }

  return { store, createCalls, settleCalls, results, buildCall, checkoutCall, admin, submitCheckout, acceptOrder, webhook, setTime };
}

test('checkout refuses accepted historical and under-cost orders before creating payments', async () => {
  const { store, acceptOrder, checkoutCall, submitCheckout, createCalls } = fixture();
  const access = await acceptOrder();
  const legacy = await store.getOrder(access.id);
  legacy.order.quote.pricingVersion = 1;
  assert.equal(await store.putOrder(legacy.order, legacy.etag), true);
  assert.equal((await checkoutCall(access)).status, 409);
  assert.equal((await submitCheckout(access, { action: 'start', method: 'card-wallet' })).status, 409);

  const underCost = await store.getOrder(access.id);
  underCost.order.quote.pricingVersion = 2;
  underCost.order.quote.costBudget.otherCostCents = 50_000;
  assert.equal(await store.putOrder(underCost.order, underCost.etag), true);
  assert.equal((await submitCheckout(access, { action: 'start', method: 'paypal' })).status, 409);
  assert.equal(createCalls.length, 0);
});

test('guest checkout charges the accepted amounts and marks each phase paid only after provider confirmation', async () => {
  const { createCalls, settleCalls, results, buildCall, checkoutCall, admin, submitCheckout, acceptOrder, webhook } = fixture();
  const access = await acceptOrder();
  const initial = await checkoutCall(access);
  assert.equal(initial.status, 200);
  assert.match(initial.headers.get('cache-control'), /no-store/);
  assert.deepEqual(await initial.json(), { phase: 'deposit', amountCents: 40_000,
    methods: [{ id: 'card-wallet' }, { id: 'cash-app' }, { id: 'paypal' }], attempt: null, test: false, payByAt: '2026-12-09T05:00:00.000Z' });

  const opening = await submitCheckout(access, { action: 'start', method: 'card-wallet', amountCents: 1, currency: 'EUR' });
  assert.equal(opening.status, 200);
  const { attempt: deposit } = await opening.json();
  assert.equal(createCalls.length, 1);
  const [depositCall] = createCalls;
  assert.deepEqual([depositCall.orderId, depositCall.phase, depositCall.currency, depositCall.amountCents], [access.id, 'deposit', 'USD', 40_000]);
  assert.equal(depositCall.customerEmail, buyerEmail);
  assert.equal(depositCall.expiresAt, Date.parse('2026-12-07T18:00:00Z') / 1000);
  const verify = { action: 'verify', attemptId: deposit.id };
  assert.equal((await submitCheckout({ id: access.id }, verify)).status, 404);
  assert.equal((await submitCheckout(access, verify, { Origin: 'https://other.example.test' })).status, 403);
  assert.equal((await submitCheckout(access, { ...verify, reference: 'another-processing-reference' })).status, 409);
  assert.equal(settleCalls.length, 0);

  const state = new URL(depositCall.returnUrl).searchParams.get('state');
  const wrongState = `${state[0] === 'a' ? 'b' : 'a'}${state.slice(1)}`;
  assert.equal((await submitCheckout({}, { action: 'return', state: wrongState })).status, 404);
  const validReturn = { action: 'return', state };
  assert.deepEqual(await (await submitCheckout({}, validReturn)).json(), { status: 'pending' });
  assert.equal((await (await buildCall(access)).json()).order.status, 'accepted');
  results.set(deposit.reference, { status: 'paid', paidAt: time, receiptUrl: 'https://unapproved.example.test/receipt' });
  assert.deepEqual(await (await submitCheckout({}, validReturn)).json(), { status: 'paid' });
  assert.deepEqual(await (await submitCheckout(access, verify)).json(), { status: 'paid' });
  const paidDeposit = (await (await buildCall(access)).json()).order;
  assert.equal(paidDeposit.status, 'deposit_paid');
  assert.equal(paidDeposit.depositPaidAt, time);
  assert.equal(paidDeposit.depositReceiptLink, undefined);
  assert.equal(settleCalls.length, 2);

  assert.equal((await admin(access.id, { action: 'uploadPhoto', name: 'Build photo', data: photo })).status, 200);
  assert.equal((await admin(access.id, { action: 'ready', testSummary: 'Stress tests passed.' })).status, 200);
  const { attempt: balance, amountCents } = await (await submitCheckout(access, { action: 'start', method: 'paypal' })).json();
  assert.equal(amountCents, 97_400);
  assert.equal(createCalls[1].amountCents, 97_400);
  assert.equal(createCalls[1].phase, 'balance');
  const event = { orderId: access.id, phase: 'balance', attemptId: balance.id, reference: balance.reference };
  const trusted = { 'x-test-webhook': 'verified' };
  results.set(balance.reference, { status: 'paid', paidAt: time });
  assert.equal((await webhook('paypal', event)).status, 400);
  assert.equal((await webhook('stripe', event, trusted)).status, 200);
  assert.equal((await webhook('paypal', { ...event, reference: 'wrong-reference' }, trusted)).status, 200);
  assert.equal(settleCalls.length, 2);
  assert.equal((await webhook('paypal', event, trusted)).status, 200);
  assert.equal((await webhook('paypal', event, trusted)).status, 200);
  assert.equal(settleCalls.length, 3);
  const paid = (await (await buildCall(access)).json()).order;
  assert.equal(paid.status, 'paid');
  assert.equal(paid.balancePaidAt, time);
  assert.deepEqual(await (await checkoutCall(access)).json(), { phase: null, methods: [] });
});

test('an expired price blocks new payment but lets the authorized customer verify an existing charge', async () => {
  const { setTime, acceptOrder, checkoutCall, submitCheckout, createCalls, settleCalls, results, admin } = fixture();
  const access = await acceptOrder();
  const other = await acceptOrder();
  setTime('2026-12-09T04:48:00.000Z');
  assert.deepEqual((await (await checkoutCall(access)).json()).methods, [{ id: 'paypal' }]);
  assert.equal((await submitCheckout(access, { action: 'start', method: 'card-wallet' })).status, 409);
  const { attempt } = await (await submitCheckout(access, { action: 'start', method: 'paypal' })).json();
  setTime('2026-12-09T05:00:00.000Z');
  const expired = await (await checkoutCall(access)).json();
  assert.equal(expired.pricingExpired, true);
  assert.equal(expired.attempt.reference, attempt.reference);
  assert.equal(expired.attempt.url, undefined);
  assert.deepEqual(expired.methods, []);
  assert.equal((await checkoutCall(other)).status, 409);
  assert.equal((await submitCheckout(other, { action: 'start', method: 'paypal' })).status, 409);
  assert.equal(createCalls.length, 1);
  assert.deepEqual(await (await submitCheckout(access, { action: 'verify', attemptId: attempt.id })).json(), { status: 'pending' });
  assert.equal(settleCalls[0].allowCapture, false);
  results.set(attempt.reference, { status: 'paid', paidAt: '2026-12-09T04:59:00.000Z' });
  assert.deepEqual(await (await submitCheckout(access, { action: 'verify', attemptId: attempt.id })).json(), { status: 'paid' });
  assert.equal((await admin(access.id, { action: 'uploadPhoto', name: 'Build photo', data: photo })).status, 200);
  assert.equal((await admin(access.id, { action: 'ready', testSummary: 'Tests passed.' })).status, 200);
  assert.equal((await submitCheckout(access, { action: 'start', method: 'card-wallet' })).status, 200);
  assert.equal((await admin(access.id, { action: 'balanceLink', url: manualLink })).status, 409);
  assert.equal(createCalls[1].allowCapture, true);
});

test('an exact-order Mega Payments link excludes managed checkout for the same payment', async () => {
  const { createCalls, checkoutCall, buildCall, admin, submitCheckout, acceptOrder } = fixture();
  const access = await acceptOrder({ depositLink: manualLink });
  assert.equal((await (await buildCall(access)).json()).order.depositLink, manualLink);
  assert.deepEqual(await (await checkoutCall(access)).json(), { phase: null, methods: [] });
  assert.equal((await submitCheckout(access, { action: 'start', method: 'paypal' })).status, 409);
  assert.equal(createCalls.length, 0);
  assert.equal((await admin(access.id, { action: 'confirmDeposit', amountCents: 40_000, processorReference: 'MEGA-FIXTURE-ID', processorPaidAt: time })).status, 200);
});

test('shipped orders use the fixed-amount manual workflow', async () => {
  const { acceptOrder, buildCall, checkoutCall, submitCheckout, createCalls } = fixture();
  const access = await acceptOrder({ fulfillment: 'shipping' });
  assert.equal((await (await buildCall(access)).json()).order.managedCheckout, false);
  assert.deepEqual(await (await checkoutCall(access)).json(), { phase: null, methods: [] });
  assert.equal((await submitCheckout(access, { action: 'start', method: 'paypal' })).status, 409);
  assert.equal(createCalls.length, 0);
});

test('only a provider-closed unpaid checkout lets the shopper switch methods', async () => {
  const { acceptOrder, submitCheckout, results } = fixture();
  const access = await acceptOrder();
  const { attempt } = await (await submitCheckout(access, { action: 'start', method: 'card-wallet' })).json();
  assert.equal(attempt.canCancel, true);
  assert.deepEqual(await (await submitCheckout(access, { action: 'close', attemptId: attempt.id })).json(), { status: 'retry' });
  const { attempt: next } = await (await submitCheckout(access, { action: 'start', method: 'cash-app' })).json();
  results.set(next.reference, { status: 'paid', paidAt: time });
  assert.deepEqual(await (await submitCheckout(access, { action: 'close', attemptId: next.id })).json(), { status: 'paid' });
  assert.equal((await submitCheckout(access, { action: 'start', method: 'paypal' })).status, 409);
});

test('only the account owner can open checkout and two different methods cannot open for the same phase', async () => {
  const { createCalls, checkoutCall, admin, submitCheckout, acceptOrder } = fixture();
  const access = await acceptOrder({ customer: 'account-owner' });
  assert.equal(access.token, undefined);
  assert.equal((await checkoutCall({ ...access, customer: 'another-account' })).status, 404);
  assert.equal((await checkoutCall({ id: access.id })).status, 404);
  const racing = await Promise.all(['card-wallet', 'paypal'].map(method => submitCheckout(access, { action: 'start', method })));
  assert.deepEqual(racing.map(response => response.status).sort(), [200, 409]);
  assert.equal(createCalls.length, 1);
  const { attempt, methods } = await (await checkoutCall(access)).json();
  assert.deepEqual(methods, [{ id: attempt.method }]);
  assert.equal((await admin(access.id, { action: 'depositLink', url: manualLink })).status, 409);
  assert.equal((await admin(access.id, { action: 'confirmDeposit' })).status, 409);
  assert.equal((await submitCheckout({ ...access, customer: 'another-account' }, { action: 'verify', attemptId: attempt.id })).status, 404);
  const reopened = await submitCheckout(access, { action: 'start', method: attempt.method });
  assert.deepEqual((await reopened.json()).attempt, attempt);
  assert.equal(createCalls.length, 1);
});
