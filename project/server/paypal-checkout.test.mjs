import assert from 'node:assert/strict';
import test from 'node:test';
import { createPayPalCheckoutProvider } from './paypal-checkout.mjs';

const merchantId = 'AABBCCDDEEFF0';
const payment = {
  reference: '3NJ12507K2376760G',
  method: 'paypal',
  orderId: '0123456789abcdef01234567',
  attemptId: '1d03229a-9579-4a7d-82f5-ce6c63d0315b',
  phase: 'deposit',
  amountCents: 14900,
  currency: 'USD',
  fulfillment: 'pickup',
  country: 'US',
  returnUrl: 'https://example.test/custom-build/order?payment=return',
  cancelUrl: 'https://example.test/custom-build/order?payment=cancel',
};
const amount = { currency_code: 'USD', value: '149.00' };
const approval = `https://www.sandbox.paypal.com/checkoutnow?token=${payment.reference}`;
const capture = { id: '11223344556677889', status: 'COMPLETED', final_capture: true, amount, create_time: '2026-12-07T17:45:22Z' };
const token = { token_type: 'Bearer', access_token: 'test-paypal-token' };
const webhookId = '0NH55953DH663215D';
const webhookHeaders = {
  'content-type': 'application/json',
  'paypal-auth-algo': 'SHA256withRSA',
  'paypal-cert-url': 'https://api.sandbox.paypal.com/v1/notifications/certs/CERT-360caa42-fca2a594-ab66f33d',
  'paypal-transmission-id': 'db49fb10-1343-11ef-ac58-e32457403f67',
  'paypal-transmission-time': '2026-12-07T17:45:22Z',
  'paypal-transmission-sig': 'YWJjZA==',
};

function provider(responses, overrides = {}) {
  const calls = [];
  const payPal = createPayPalCheckoutProvider({
    clientId: 'test-client',
    clientSecret: 'test-secret',
    merchantId,
    fetchImpl: async (url, options) => {
      calls.push({ url, ...options });
      const next = responses.shift();
      if (!next) assert.fail(`Unexpected fetch ${url}`);
      if (next instanceof Response) return next;
      return Response.json(next);
    },
    ...overrides,
  });
  return { payPal, calls };
}

function order(status, { method = 'paypal', ...overrides } = {}) {
  return {
    id: payment.reference,
    intent: 'CAPTURE',
    status,
    payment_source: { [method]: {} },
    purchase_units: [{
      reference_id: payment.attemptId,
      custom_id: `${payment.orderId}:${payment.phase}:${payment.attemptId}`,
      payee: { merchant_id: merchantId },
      amount,
      ...overrides,
    }],
  };
}

function webhookRequest(body, headers = webhookHeaders) {
  return new Request('https://example.test/api/build-checkout/webhooks/paypal', { body, headers, method: 'POST' });
}

test('uses merchant credentials, fixed order metadata and a stable authorization request ID', async () => {
  const created = { id: payment.reference, links: [{ rel: 'payer-action', href: approval }] };
  const { payPal, calls } = provider([token, created, token, created]);
  assert.deepEqual(payPal.methods, ['paypal']);
  assert.equal(payPal.venmoClient, undefined);
  assert.deepEqual(await payPal.create(payment), { reference: payment.reference, url: approval });
  await payPal.create(payment);
  assert.equal(calls[0].url, 'https://api-m.sandbox.paypal.com/v1/oauth2/token');
  assert.equal(calls[0].headers.Authorization, `Basic ${Buffer.from('test-client:test-secret').toString('base64')}`);
  assert.equal(calls[0].body, 'grant_type=client_credentials');
  assert.equal(calls[1].url, 'https://api-m.sandbox.paypal.com/v2/checkout/orders');
  assert.equal(calls[1].headers.Authorization, 'Bearer test-paypal-token');
  assert.equal(calls[1].redirect, 'error');
  assert.match(calls[1].headers['PayPal-Request-Id'], /^[a-f0-9]{32}$/);
  assert.equal(calls[1].headers['PayPal-Request-Id'], calls[3].headers['PayPal-Request-Id']);
  const body = JSON.parse(calls[1].body);
  assert.equal(body.intent, 'CAPTURE');
  assert.deepEqual(body.purchase_units[0].amount, amount);
  assert.equal(body.purchase_units[0].reference_id, payment.attemptId);
  assert.equal(body.purchase_units[0].custom_id, `${payment.orderId}:deposit:${payment.attemptId}`);
  assert.equal(body.purchase_units[0].payee.merchant_id, merchantId);
  assert.deepEqual(body.payment_source.paypal.experience_context, {
    shipping_preference: 'NO_SHIPPING',
    return_url: payment.returnUrl,
    cancel_url: payment.cancelUrl,
    user_action: 'PAY_NOW',
  });
});

test('rejects an unexpected checkout redirect or token', async () => {
  for (const href of ['https://other.example/checkoutnow', `${approval}&token=OTHER`, approval.replace('sandbox.', '')]) {
    const { payPal } = provider([token, { id: payment.reference, links: [{ rel: 'approve', href }] }]);
    await assert.rejects(payPal.create(payment), /could not confirm/);
  }
});

test('uses US-only Venmo merchant checkout when enabled', async () => {
  const { payPal, calls } = provider([token, { id: payment.reference }], { enableVenmo: true });
  assert.deepEqual(payPal.methods, ['paypal', 'venmo']);
  assert.deepEqual(payPal.venmoClient, { clientId: 'test-client', environment: 'sandbox' });
  await assert.rejects(payPal.create({ ...payment, method: 'venmo', country: 'CA' }));
  const result = await payPal.create({ ...payment, method: 'venmo', fulfillment: 'shipping' });
  assert.deepEqual(result, { reference: payment.reference, presentation: 'venmo-sdk' });
  assert.deepEqual(JSON.parse(calls[1].body).payment_source, {
    venmo: { experience_context: { shipping_preference: 'GET_FROM_FILE' } },
  });
});

test('captures an approved order and verifies full settled details using the merchant API', async () => {
  const { payPal, calls } = provider([token, order('APPROVED'), { id: payment.reference },
    order('COMPLETED', { payments: { captures: [capture] } })]);
  assert.deepEqual(await payPal.settle(payment), { status: 'paid', paidAt: '2026-12-07T17:45:22.000Z' });
  assert.ok(calls[2].url.endsWith(`/${payment.reference}/capture`));
  assert.equal(calls[2].method, 'POST');
  assert.match(calls[2].headers['PayPal-Request-Id'], /^[a-f0-9]{32}$/);
  assert.equal(calls[3].method, undefined);
});

test('recovers an already captured order without recording a second payment', async () => {
  const alreadyCaptured = Response.json({ details: [{ issue: 'ORDER_ALREADY_CAPTURED' }] }, { status: 422 });
  const { payPal, calls } = provider([token, order('APPROVED'), alreadyCaptured,
    order('COMPLETED', { payments: { captures: [capture] } }), token, order('COMPLETED', { payments: { captures: [capture] } })]);
  assert.equal((await payPal.settle(payment)).status, 'paid');
  assert.equal((await payPal.settle(payment)).status, 'paid');
  assert.equal(calls.filter(call => call.url.endsWith('/capture')).length, 1);
});

test('a PayPal approval past the quote cutoff cannot begin a capture', async () => {
  const now = '2026-12-09T05:00:00.000Z';
  const { payPal, calls } = provider([token, order('APPROVED'), token, order('COMPLETED', { payments: { captures: [capture] } })],
    { clock: () => new Date(now) });
  assert.deepEqual(await payPal.settle({ ...payment, allowCapture: true, payByAt: now }), { status: 'pending' });
  assert.equal((await payPal.settle({ ...payment, allowCapture: false, payByAt: now })).status, 'paid');
  assert.equal(calls.filter(call => call.url.endsWith('/capture')).length, 0);
});

test('never captures a mismatched order, merchant, amount, funding source or shipping address', async () => {
  for (const remoteOrder of [
    { ...order('APPROVED'), id: '11223344556677889' },
    order('APPROVED', { custom_id: 'different-phase' }),
    order('APPROVED', { amount: { currency_code: 'CAD', value: '149.00' } }),
    order('APPROVED', { amount: { currency_code: 'USD', value: '148.99' } }),
    order('APPROVED', { payee: { merchant_id: 'LLMMNNOOPPQQ0' } }),
    order('APPROVED', { method: 'venmo' }),
  ]) {
    const { payPal, calls } = provider([token, remoteOrder]);
    await assert.rejects(payPal.settle(payment));
    assert.equal(calls.length, 2);
  }
  const { payPal, calls } = provider([token, order('APPROVED', {
    shipping: { address: { address_line_1: 'Example street', country_code: 'US', postal_code: '35601' } },
  })]);
  await assert.rejects(payPal.settle({ ...payment, fulfillment: 'shipping', postalCode: '48101' }));
  assert.equal(calls.length, 2);
});

test('does not treat a PayPal order as paid unless the final capture confirms the entire amount', async () => {
  for (const { status, captures, expected } of [
    { status: 'CREATED', captures: [], expected: 'pending' },
    { status: 'VOIDED', captures: [], expected: 'retry' },
    { status: 'COMPLETED', captures: [], expected: 'pending' },
    { status: 'COMPLETED', captures: [{ ...capture, status: 'PENDING' }], expected: 'pending' },
    { status: 'COMPLETED', captures: [{ ...capture, status: 'DECLINED' }], expected: 'retry' },
    { status: 'COMPLETED', captures: [{ ...capture, status: 'REFUNDED' }], expected: 'pending' },
    { status: 'COMPLETED', captures: [{ ...capture, final_capture: false }], expected: 'pending' },
  ]) {
    const { payPal, calls } = provider([token, order(status, { payments: { captures } })]);
    assert.deepEqual(await payPal.settle(payment), { status: expected });
    assert.equal(calls.length, 2);
  }
  const { payPal } = provider([token, order('COMPLETED', {
    payments: { captures: [{ ...capture, amount: { ...amount, value: '148.99' } }] },
  })]);
  await assert.rejects(payPal.settle(payment));
});

test('verifies signature with original JSON bytes before fetching the PayPal order association', async () => {
  const raw = JSON.stringify({ event_type: 'CHECKOUT.ORDER.APPROVED', resource: { id: payment.reference } }, null, 2);
  const { payPal, calls } = provider([token, { verification_status: 'SUCCESS' }, order('APPROVED')], { webhookId });
  assert.deepEqual(await payPal.webhook(webhookRequest(raw)), {
    orderId: payment.orderId, phase: payment.phase, attemptId: payment.attemptId, reference: payment.reference,
  });
  assert.equal(calls[1].url, 'https://api-m.sandbox.paypal.com/v1/notifications/verify-webhook-signature');
  assert.equal(calls[1].headers.Authorization, 'Bearer test-paypal-token');
  assert.ok(calls[1].body.endsWith(`"webhook_event":${raw}}`));
  assert.equal(JSON.parse(calls[1].body).webhook_id, webhookId);
  assert.equal(JSON.parse(calls[1].body).auth_algo, 'SHA256withRSA');
  assert.equal(calls[2].url, `https://api-m.sandbox.paypal.com/v2/checkout/orders/${payment.reference}?fields=payment_source`);
});

test('does not route a forged signature, cross-environment certificate, or unrelated capture', async () => {
  const raw = JSON.stringify({
    event_type: 'PAYMENT.CAPTURE.COMPLETED',
    resource: { supplementary_data: { related_ids: { order_id: payment.reference } } },
  });
  const { payPal, calls } = provider([token, { verification_status: 'FAILURE' }], { webhookId });
  await assert.rejects(payPal.webhook(webhookRequest(raw, {
    ...webhookHeaders, 'paypal-cert-url': 'https://api.paypal.com/v1/notifications/certs/CERT-X',
  })), { status: 400 });
  assert.equal(calls.length, 0);
  await assert.rejects(payPal.webhook(webhookRequest(raw)), { status: 400 });
  assert.equal(calls.length, 2);

  const { payPal: other } = provider([token, { verification_status: 'SUCCESS' }, order('COMPLETED', {
    custom_id: 'other-store',
  })], { webhookId });
  assert.equal(await other.webhook(webhookRequest(raw)), null);
});
