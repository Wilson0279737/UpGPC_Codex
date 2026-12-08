import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { createStripeCheckoutProvider } from './stripe-checkout.mjs';

const secretKey = 'sk_test_fixture';
const webhookSecret = 'whsec_fixture';
const orderId = 'a'.repeat(24);
const attemptId = '4cf3915e-c73a-4d4a-b791-fe090d1c6ee2';
const reference = 'cs_test_fixture123';
const metadata = { order_id: orderId, attempt_id: attemptId, phase: 'deposit' };
const checkoutUrl = `https://checkout.stripe.com/c/pay/${reference}#provider-data`;
const receiptUrl = 'https://pay.stripe.com/receipts/payment/fixture';
const payment = { orderId, attemptId, phase: 'deposit', amountCents: 40_000, currency: 'USD' };
const callback = {
  customerEmail: 'buyer@example.test',
  returnUrl: 'https://www.example.test/custom-build/order?payment=test-return',
  cancelUrl: 'https://www.example.test/custom-build/order?payment=test-cancel',
};
const created = {
  id: reference, object: 'checkout.session', livemode: false, mode: 'payment', client_reference_id: orderId,
  metadata, currency: 'usd', amount_total: payment.amountCents, status: 'open', payment_status: 'unpaid', url: checkoutUrl,
};
const charge = {
  object: 'charge', livemode: false, paid: true, captured: true, payment_intent: 'pi_test_fixture', currency: 'usd',
  amount_captured: payment.amountCents, amount_refunded: 0, disputed: false, created: 1_785_000_000, receipt_url: receiptUrl,
};
const intent = {
  id: 'pi_test_fixture', object: 'payment_intent', livemode: false, status: 'succeeded', currency: 'usd',
  metadata, amount_received: payment.amountCents, latest_charge: charge,
};
const paid = { ...created, status: 'complete', payment_status: 'paid', payment_intent: intent };

test('Stripe hosts fixed-amount wallet and Cash App checkouts and binds them to an idempotent attempt', async () => {
  assert.equal(createStripeCheckoutProvider(), null);
  const calls = [];
  const provider = createStripeCheckoutProvider({ secretKey, fetchImpl: async (url, options) => {
    calls.push({ url, ...options });
    return Response.json(created);
  } });
  assert.deepEqual(provider.methods, ['card-wallet', 'cash-app']);
  for (const method of provider.methods) {
    assert.deepEqual(await provider.create({ ...payment, ...callback, method }), { reference, url: checkoutUrl });
  }
  assert.deepEqual(calls.map(call => call.body.get('payment_method_types[0]')), ['card', 'cashapp']);
  for (const { url, body, headers, method } of calls) {
    assert.equal(url, 'https://api.stripe.com/v1/checkout/sessions');
    assert.equal(method, 'POST');
    assert.equal(headers['Idempotency-Key'], `upgpc-session-${attemptId}`);
    assert.equal(headers.Authorization, `Bearer ${secretKey}`);
    assert.equal(body.get('client_reference_id'), orderId);
    assert.equal(body.get('metadata[phase]'), 'deposit');
    assert.equal(body.get('payment_intent_data[metadata][attempt_id]'), attemptId);
    assert.equal(body.get('payment_intent_data[capture_method]'), 'automatic');
    assert.equal(body.get('line_items[0][price_data][unit_amount]'), '40000');
    assert.equal(body.get('adaptive_pricing[enabled]'), 'false');
    assert.equal(body.get('success_url'), callback.returnUrl);
  }
  await assert.rejects(provider.create({ ...payment, ...callback, method: 'card-wallet', returnUrl: `${callback.returnUrl}#private-order` }), /return address/);
  await assert.rejects(provider.create({ ...payment, ...callback, method: 'cash-app', currency: 'EUR' }), /invalid/);
  assert.equal(calls.length, 2);
});

test('Stripe checkout accepts only its hosted URL and a session matching the intended order', async () => {
  let data = { ...created, url: 'https://checkout.stripe.com.example.test/c/pay/not-stripe' };
  const provider = createStripeCheckoutProvider({ secretKey, fetchImpl: async () => Response.json(data) });
  const options = { ...payment, ...callback, method: 'card-wallet' };
  await assert.rejects(provider.create(options), /could not start/);
  data = { ...created, url: 'https://checkout.stripe.com/c/pay/cs_test_wrong1234' };
  await assert.rejects(provider.create(options), /could not start/);
  data = { ...created, amount_total: 10_000 };
  await assert.rejects(provider.create(options), /does not match/);
  data = { ...created, livemode: true };
  await assert.rejects(provider.create(options), /does not match/);
});

test('Stripe deposit sessions honor the selected cutoff and reject an insufficient payment window', async () => {
  const now = 1_785_000_000;
  const expiresAt = now + 3600;
  let providerExpiry = expiresAt;
  let calls = 0;
  const provider = createStripeCheckoutProvider({ secretKey, clock: () => new Date(now * 1000), fetchImpl: async (_url, request) => {
    calls += 1;
    assert.equal(request.body.get('expires_at'), String(expiresAt));
    return Response.json({ ...created, expires_at: providerExpiry });
  } });
  assert.deepEqual(await provider.create({ ...payment, ...callback, method: 'card-wallet', expiresAt }), { reference, url: checkoutUrl });
  await assert.rejects(provider.create({ ...payment, ...callback, method: 'card-wallet', expiresAt: now + 180 }), /not enough time/);
  assert.equal(calls, 1);
  providerExpiry += 1;
  await assert.rejects(provider.create({ ...payment, ...callback, method: 'card-wallet', expiresAt }), /could not start/);
});

test('settlement verifies captured funds, rejects mismatches, and only unlocks terminal unpaid sessions', async () => {
  let data = paid;
  const provider = createStripeCheckoutProvider({ secretKey, fetchImpl: async address => {
    const url = new URL(address);
    assert.equal(url.pathname, `/v1/checkout/sessions/${reference}`);
    assert.equal(url.searchParams.get('expand[]'), 'payment_intent.latest_charge');
    return Response.json(data);
  } });
  const options = { ...payment, reference };
  assert.deepEqual(await provider.settle(options), { status: 'paid', paidAt: new Date(charge.created * 1000).toISOString(), receiptUrl });
  data = { ...paid, metadata: { ...metadata, attempt_id: 'other-attempt' } };
  await assert.rejects(provider.settle(options), /does not match/);
  data = { ...paid, payment_intent: { ...intent, amount_received: 39_999 } };
  await assert.rejects(provider.settle(options), /merchant review/);
  data = { ...paid, payment_intent: { ...intent, latest_charge: { ...charge, amount_refunded: 100 } } };
  await assert.rejects(provider.settle(options), /merchant review/);
  data = { ...paid, payment_intent: { ...intent, latest_charge: { ...charge, receipt_url: 'https://host.example.test/receipts/example' } } };
  assert.equal((await provider.settle(options)).receiptUrl, undefined);
  data = { ...created, status: 'complete', payment_intent: { status: 'processing' } };
  assert.deepEqual(await provider.settle(options), { status: 'pending' });
  data = { ...created, status: 'expired', payment_intent: { status: 'processing' } };
  assert.deepEqual(await provider.settle(options), { status: 'pending' });
  data = { ...created, status: 'expired', payment_intent: { status: 'canceled' } };
  assert.deepEqual(await provider.settle(options), { status: 'retry' });
});

test('checkout expiration rechecks payment when a customer completes payment at the same time', async () => {
  let data = created;
  const calls = [];
  const provider = createStripeCheckoutProvider({ secretKey, fetchImpl: async (address, { method, headers }) => {
    calls.push(method);
    if (method === 'GET') return Response.json(data);
    assert.equal(new URL(address).pathname, `/v1/checkout/sessions/${reference}/expire`);
    assert.equal(headers['Idempotency-Key'], `upgpc-expire-${attemptId}`);
    data = paid;
    return Response.json({}, { status: 400 });
  } });
  assert.equal((await provider.cancel({ ...payment, reference })).status, 'paid');
  assert.deepEqual(calls, ['GET', 'POST', 'GET']);
});

test('webhook validates the exact raw body and timestamp and provides a routing hint only', async () => {
  const provider = createStripeCheckoutProvider({ secretKey, webhookSecret });
  const event = { object: 'event', type: 'checkout.session.completed', livemode: false, data: { object: paid } };
  const rawBody = JSON.stringify(event);
  const timestamp = Math.floor(Date.now() / 1000);
  const signedValue = (body, time) => `t=${time},v1=${createHmac('sha256', webhookSecret).update(`${time}.${body}`).digest('hex')}`;
  const makeRequest = (body, signature) => new Request('https://www.example.test/api/checkout/stripe', {
    method: 'POST', headers: { 'stripe-signature': signature }, body,
  });
  assert.deepEqual(await provider.webhook(makeRequest(rawBody, signedValue(rawBody, timestamp))), {
    orderId, attemptId, phase: 'deposit', reference,
  });
  await assert.rejects(provider.webhook(makeRequest(`${rawBody} `, signedValue(rawBody, timestamp))), /Invalid Stripe notification/);
  await assert.rejects(provider.webhook(makeRequest(rawBody, signedValue(rawBody, timestamp - 600))), /Invalid Stripe notification/);
  const unrelated = JSON.stringify({ ...event, type: 'charge.succeeded' });
  assert.equal(await provider.webhook(makeRequest(unrelated, signedValue(unrelated, timestamp))), null);
});
