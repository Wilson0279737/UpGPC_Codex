import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import terms from '../shared/custom-build-terms.json' with { type: 'json' };
import { createBuildHandler, createMemoryBuildStore, serializeCustomerOrder } from './custom-build.mjs';

const adminKey = 'test-token-only-local-example';
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2CYAAAAASUVORK5CYII=';

function fixture(options = {}) {
  let time = '2026-12-07T16:00:00Z';
  const handle = createBuildHandler({
    store: createMemoryBuildStore(), adminKey, paymentHosts: ['checkout.example.test'], clock: () => new Date(time), ...options,
  });
  const call = (method, body, token, query = '', headers = {}) => handle(new Request(`https://store.example.test/api/custom-build${query}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }));
  const request = { requestId: randomUUID(), name: 'Test Customer', email: 'customer@example.test', fulfillment: 'shipping',
    country: 'US', postalCode: '48473', allowTestedParts: true, parts: [{ category: 'gpu', model: 'Exact order GPU', specialOrder: true }] };
  const quote = { parts: [{ category: 'gpu', model: 'Exact order GPU', condition: 'tested-used', priceCents: 120_000, landedCostCents: 110_000, costEvidence: 'Inventory hold GPU-123' }],
    costBudget: { shippingCostCents: 4000, otherCostCents: 10_000, paymentFeeReserveCents: 8000 },
    costsVerified: true, shippingCents: 4500, taxCents: 2500, depositCents: 40_000, expiresOn: '2026-12-08', readyBy: '2026-12-14' };
  return { call, request, quote, setTime: value => { time = value; } };
}

test('quote acceptance, payments, photos and tracking remain scoped to the correct order state', async () => {
  const { call, request, quote } = fixture();
  const submitted = await call('POST', request);
  assert.equal(submitted.status, 201);
  const { orderId, accessToken } = await submitted.json();
  const query = `?id=${orderId}`;
  const status = await call('GET', undefined, accessToken, query);
  assert.match(status.headers.get('Cache-Control'), /no-store/);
  assert.equal((await status.json()).order.status, 'requested');
  assert.equal((await call('GET', undefined, 'wrong-link', query)).status, 401);
  assert.equal((await call('GET', undefined, accessToken)).status, 401);
  assert.equal((await call('PATCH', { action: 'confirmDeposit' }, accessToken, query)).status, 403);
  assert.equal((await call('PATCH', { action: 'complete', tracking: 'a' }, adminKey, query)).status, 409);

  const depositLink = 'https://checkout.example.test/invoice/deposit';
  const published = await call('PATCH', { action: 'quote', quote, depositLink, depositLinkExpiresOnTime: true }, adminKey, query);
  assert.equal(published.status, 200);
  const { version: quoteVersion, totalCents, buildFeeCents } = (await published.json()).order.quote;
  assert.equal(totalCents, 141_900);
  assert.equal(buildFeeCents, 14_900);
  assert.equal((await (await call('GET', undefined, accessToken, query)).json()).order.depositLink, undefined);
  const acceptance = { action: 'accept', termsAccepted: true, termsVersion: terms.version, quoteVersion };
  assert.equal((await call('PATCH', acceptance, adminKey, query)).status, 403);
  assert.equal((await call('PATCH', { ...acceptance, termsVersion: 'wrong' }, accessToken, query)).status, 409);
  const accepted = (await (await call('PATCH', acceptance, accessToken, query)).json()).order;
  assert.equal(accepted.status, 'accepted');
  assert.equal(accepted.depositLink, depositLink);
  assert.equal(accepted.acceptedQuoteVersion, quoteVersion);
  assert.deepEqual(accepted.acceptedTerms, terms.sections);
  assert.equal((await call('PATCH', { action: 'quote', quote }, adminKey, query)).status, 409);
  const depositReceipt = 'https://checkout.example.test/receipt/deposit';
  assert.equal((await call('PATCH', { action: 'confirmDeposit', receiptUrl: 'https://unapproved.example.test/receipt' }, adminKey, query)).status, 400);
  assert.equal((await call('PATCH', { action: 'confirmDeposit', receiptUrl: depositReceipt }, adminKey, query)).status, 200);

  const upload = await call('PATCH', { action: 'uploadPhoto', name: 'Built PC', data: png }, adminKey, query);
  assert.equal(upload.status, 200);
  const [photo] = (await upload.json()).order.photos;
  const photoQuery = `${query}&photo=${photo.id}`;
  assert.equal((await call('GET', undefined, accessToken, photoQuery)).status, 404);
  assert.equal((await call('GET', undefined, undefined, photoQuery)).status, 401);
  const balanceLink = 'https://checkout.example.test/invoice/balance';
  const ready = await call('PATCH', { action: 'ready', testSummary: 'CPU/GPU stress tests passed.', balanceLink }, adminKey, query);
  assert.equal(ready.status, 200);
  const photoResponse = await call('GET', undefined, accessToken, photoQuery);
  assert.equal(photoResponse.status, 200);
  assert.equal(photoResponse.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await photoResponse.arrayBuffer()), Buffer.from(png.split(',')[1], 'base64'));
  const readyCustomer = (await (await call('PATCH', acceptance, accessToken, query)).json()).order;
  assert.equal(readyCustomer.balanceLink, balanceLink);
  assert.equal(readyCustomer.depositLink, undefined);
  assert.equal(readyCustomer.depositReceiptLink, depositReceipt);
  assert.equal(readyCustomer.balanceReceiptLink, undefined);
  const balanceReceipt = 'https://checkout.example.test/receipt/balance';
  assert.equal((await call('PATCH', { action: 'confirmBalance', receiptUrl: balanceReceipt }, adminKey, query)).status, 200);
  const complete = (await (await call('PATCH', { action: 'complete', tracking: 'FedEx TEST-TRACKING' }, adminKey, query)).json()).order;
  assert.equal(complete.status, 'completed');
  assert.equal(complete.tracking, 'FedEx TEST-TRACKING');
  const final = (await (await call('GET', undefined, accessToken, query)).json()).order;
  assert.equal(final.balanceLink, undefined);
  assert.equal(final.balanceReceiptLink, balanceReceipt);
  const list = (await (await call('GET', undefined, adminKey)).json()).orders;
  assert.deepEqual(list.map(order => order.id), [orderId]);
});

test('submission retry is idempotent and simultaneous updates cannot overwrite each other', async () => {
  const { call, request, quote } = fixture();
  const [first, second] = await Promise.all([call('POST', request), call('POST', request)]);
  assert.deepEqual([first.status, second.status].sort(), [200, 201]);
  const { orderId, accessToken } = await first.json();
  assert.deepEqual(await second.json(), { orderId, accessToken, linkedToAccount: false });
  assert.equal((await call('POST', { ...request, name: 'Different person' })).status, 409);
  const query = `?id=${orderId}`;
  const attempts = await Promise.all([call('PATCH', { action: 'quote', quote }, adminKey, query),
    call('PATCH', { action: 'quote', quote: { ...quote, taxCents: 0 } }, adminKey, query)]);
  assert.deepEqual(attempts.map(response => response.status).sort(), [200, 409]);
});

test('iPOSpays card confirmation matches an accepted amount and keeps each phase separate', async () => {
  const { call, request, quote, setTime } = fixture();
  const submitted = await call('POST', request);
  assert.equal(submitted.status, 201);
  const { orderId, accessToken } = await submitted.json();
  const query = `?id=${orderId}`;
  const patch = (body, token = adminKey) => call('PATCH', body, token, query);
  const read = async token => (await (await call('GET', undefined, token, query)).json()).order;
  const depositLink = 'https://pay.ipospays.com/externalPay?t=fixture-only-deposit';
  const deposit = { amountCents: quote.depositCents, processorReference: '0001-CardDeposit' };
  const processorPaidAt = '2026-12-07T17:20:00.000Z';
  const confirmation = { action: 'confirmDeposit', ...deposit, processorPaidAt };
  const attachDeposit = { action: 'depositLink', url: depositLink, depositLinkExpiresOnTime: true };
  assert.equal((await patch({ action: 'quote', quote, depositLink, depositLinkExpiresOnTime: true })).status, 409);
  const published = await patch({ action: 'quote', quote });
  assert.equal(published.status, 200);
  const { version, totalCents } = (await published.json()).order.quote;
  assert.equal((await patch(attachDeposit)).status, 409);
  assert.equal((await patch({ action: 'accept', termsAccepted: true, termsVersion: terms.version, quoteVersion: version }, accessToken)).status, 200);
  assert.equal((await patch(attachDeposit)).status, 200);
  assert.equal((await read(accessToken)).depositLink, depositLink);
  assert.equal((await patch({ ...attachDeposit, url: `${depositLink}&source=alternate`, previousDepositLinkVoided: true })).status, 409);
  assert.equal((await patch(confirmation, accessToken)).status, 403);
  assert.equal((await patch({ action: 'confirmDeposit' })).status, 400);
  assert.equal((await patch({ ...confirmation, processorReference: 'id\nextra data' })).status, 400);
  assert.equal((await patch({ ...confirmation, amountCents: deposit.amountCents - 1 })).status, 422);
  assert.equal((await patch({ ...confirmation, processorPaidAt: undefined })).status, 422);
  assert.equal((await patch({ ...confirmation, processorPaidAt: '2026-12-07T15:59:59.000Z' })).status, 422);
  assert.equal((await patch(confirmation)).status, 422);
  assert.equal((await read(accessToken)).status, 'accepted');
  setTime('2026-12-09T05:00:00.000Z');
  assert.equal((await patch({ ...confirmation, processorPaidAt: '2026-12-09T05:00:00.000Z' })).status, 422);
  assert.equal((await patch(confirmation)).status, 200);
  assert.deepEqual((await read(adminKey)).staffCardPayments, { deposit });
  assert.equal((await read(accessToken)).staffCardPayments, undefined);
  assert.equal((await read(accessToken)).depositPaidAt, processorPaidAt);

  const reusedDeposit = `${depositLink}&source=alternate#other`;
  assert.equal((await patch({ action: 'uploadPhoto', name: 'Finished tower', data: png })).status, 200);
  const ready = { action: 'ready', testSummary: 'Tests passed.' };
  assert.equal((await patch({ ...ready, balanceLink: reusedDeposit })).status, 409);
  assert.equal((await patch(ready)).status, 200);
  const readyOrder = await read(accessToken);
  assert.equal(readyOrder.status, 'ready');
  assert.equal(readyOrder.photos.length, 1);
  assert.equal(readyOrder.balanceLink, undefined);
  assert.equal((await patch({ action: 'confirmBalance' })).status, 409);
  assert.equal((await patch({ action: 'balanceLink', url: reusedDeposit })).status, 409);

  const firstBalance = 'https://pay.ipospays.com/externalPay?t=fixture-only-first-balance';
  const balanceLink = 'https://pay.ipospays.com/externalPay?t=fixture-only-reissued-balance';
  assert.equal((await patch({ action: 'balanceLink', url: firstBalance }, accessToken)).status, 403);
  assert.equal((await patch({ action: 'balanceLink', url: firstBalance })).status, 200);
  assert.equal((await patch({ action: 'balanceLink', url: balanceLink })).status, 409);
  assert.equal((await patch({ action: 'balanceLink', url: `${firstBalance}&source=alternate`, previousBalanceLinkVoided: true })).status, 409);
  assert.equal((await patch({ action: 'balanceLink', url: balanceLink, previousBalanceLinkVoided: true })).status, 200);
  assert.equal((await read(accessToken)).balanceLink, balanceLink);

  const balance = { amountCents: totalCents - deposit.amountCents, processorReference: '0002-CardBalance' };
  assert.equal((await patch({ action: 'confirmBalance', ...balance, amountCents: balance.amountCents + 1 })).status, 422);
  assert.equal((await patch({ action: 'confirmBalance', ...balance, processorReference: deposit.processorReference.toLowerCase() })).status, 409);
  const results = await Promise.all([patch({ action: 'confirmBalance', ...balance }), patch({ action: 'confirmBalance', ...balance })]);
  assert.deepEqual(results.map(response => response.status).sort(), [200, 409]);
  const paid = await read(accessToken);
  assert.equal(paid.status, 'paid');
  assert.equal(paid.staffCardPayments, undefined);
  assert.deepEqual((await read(adminKey)).staffCardPayments, { deposit, balance });
});

test('quote intake availability is read-only and unavailable intake rejects new orders before reading data', async () => {
  const store = createMemoryBuildStore();
  const availability = '?availability=1';
  const hosted = { store, allowLocalAdmin: false, accessSecret: 'test-only-order-intake-secret', staffIds: ['example-staff-id'] };
  let canAccept = true;
  let identityReads = 0;
  const { call, request } = fixture({
    ...hosted, checkIntakeAvailability: async () => canAccept,
    getVerifiedCustomer: async () => { identityReads += 1; return null; },
  });
  const open = await call('GET', undefined, undefined, availability);
  assert.equal(open.status, 200);
  assert.deepEqual(await open.json(), { acceptsRequests: true });
  assert.match(open.headers.get('Cache-Control'), /no-store/);
  assert.equal(identityReads, 0);
  assert.equal((await call('GET', undefined, undefined, availability, { Origin: 'https://another.example.test' })).status, 403);
  assert.equal((await call('GET', undefined, undefined, availability, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  assert.equal((await call('GET')).status, 401);

  const submitted = await call('POST', request);
  assert.equal(submitted.status, 201);
  const { orderId, accessToken } = await submitted.json();
  canAccept = false;
  assert.deepEqual(await (await call('GET', undefined, undefined, availability)).json(), { acceptsRequests: false });
  const original = await call('GET', undefined, accessToken, `?id=${orderId}`);
  assert.equal(original.status, 200);

  identityReads = 0;
  const healthy = { checkIntakeAvailability: async () => true };
  for (const config of [
    { ...healthy, accessSecret: 'short' },
    { ...healthy, store: null },
    { ...healthy, staffIds: [' '] },
    {},
    { checkIntakeAvailability: async () => false },
    { checkIntakeAvailability: async () => { throw new Error('Example provider failure'); } },
  ]) {
    const unavailable = fixture({
      ...hosted, ...config,
      getVerifiedCustomer: async () => { identityReads += 1; return null; },
    });
    const result = await unavailable.call('GET', undefined, undefined, availability);
    assert.equal(result.status, 200);
    assert.deepEqual(await result.json(), { acceptsRequests: false });
    const blocked = await unavailable.call('POST', { ...request, requestId: randomUUID() });
    assert.equal(blocked.status, 503);
    assert.equal((await unavailable.call('POST')).status, 503);
  }
  assert.equal(identityReads, 0);
  assert.equal((await store.listOrders()).length, 1);
  assert.deepEqual(await (await fixture().call('GET', undefined, undefined, availability)).json(), { acceptsRequests: true });
});

test('published prices require evidence and cover every requested part and all order costs', async () => {
  const store = createMemoryBuildStore();
  const { call, request, quote } = fixture({ store });
  const { orderId, accessToken } = await (await call('POST', request)).json();
  const query = `?id=${orderId}`;
  const publish = (draft, fields = {}) => call('PATCH', { action: 'quote', quote: draft, ...fields }, adminKey, query);
  assert.equal((await publish({ ...quote, costsVerified: false })).status, 422);
  assert.equal((await publish({ ...quote, parts: quote.parts.map(part => ({ ...part, landedCostCents: undefined })) })).status, 400);
  assert.equal((await publish({ ...quote, parts: quote.parts.map(part => ({ ...part, landedCostCents: 0 })) })).status, 400);
  assert.equal((await publish({ ...quote, parts: quote.parts.map(part => ({ ...part, costEvidence: ' ' })) })).status, 422);
  assert.equal((await publish({ ...quote, parts: quote.parts.map(part => ({ ...part, category: 'cpu' })) })).status, 422);
  assert.equal((await publish({ ...quote, parts: quote.parts.map(part => ({ ...part, priceCents: 115_499 })) })).status, 422);
  assert.equal((await publish({ ...quote, costBudget: undefined })).status, 400);
  assert.equal((await publish({ ...quote, costBudget: { ...quote.costBudget, shippingCostCents: 4501 } })).status, 422);
  assert.equal((await publish({ ...quote, costBudget: { ...quote.costBudget, shippingCostCents: 0 } })).status, 422);
  assert.equal((await publish({ ...quote, costBudget: { ...quote.costBudget, paymentFeeReserveCents: 7194 } })).status, 422);
  assert.equal((await publish({ ...quote, costBudget: { ...quote.costBudget, otherCostCents: 30_000 } })).status, 422);
  assert.equal((await publish({ ...quote, expiresOn: '2026-12-09' })).status, 422);
  const depositLink = 'https://checkout.example.test/invoice/deposit';
  assert.equal((await publish(quote, { depositLink })).status, 422);
  const confirmed = await publish({ ...quote, parts: quote.parts.map(part => ({ ...part, priceCents: 115_500 })) });
  assert.equal(confirmed.status, 200);
  const staff = (await confirmed.json()).order;
  assert.equal(staff.pricingVerified, true);
  assert.equal(staff.quote.parts[0].landedCostCents, 110_000);
  assert.equal(staff.quote.parts[0].costEvidence, quote.parts[0].costEvidence);
  assert.deepEqual(staff.quote.costBudget, quote.costBudget);
  assert.equal(staff.quote.costVerifiedOn, '2026-12-07');
  assert.equal(staff.quote.payByAt, '2026-12-09T05:00:00.000Z');
  const guest = (await (await call('GET', undefined, accessToken, query)).json()).order;
  const accountOrder = serializeCustomerOrder((await store.getOrder(orderId)).order);
  for (const customerView of [guest, accountOrder]) {
    assert.equal(customerView.pricingVerified, true);
    assert.equal(customerView.quote.parts[0].priceCents, 115_500);
    assert.equal(customerView.quote.parts[0].landedCostCents, undefined);
    assert.equal(customerView.quote.parts[0].costEvidence, undefined);
    assert.equal(customerView.quote.costBudget, undefined);
    assert.equal(customerView.quote.costVerifiedOn, undefined);
  }
});

test('expired quote links are hidden and a revised quote requires fresh acceptance', async () => {
  const { call, request, quote, setTime } = fixture();
  const { orderId, accessToken } = await (await call('POST', request)).json();
  const query = `?id=${orderId}`;
  const patch = (body, token = adminKey) => call('PATCH', body, token, query);
  const getOrder = async token => (await (await call('GET', undefined, token, query)).json()).order;
  const originalLink = 'https://checkout.example.test/invoice/original';
  const revisedLink = 'https://checkout.example.test/invoice/revised';
  const { order: initial } = await (await patch({ action: 'quote', quote, depositLink: originalLink, depositLinkExpiresOnTime: true })).json();
  const accept = { action: 'accept', termsAccepted: true, termsVersion: terms.version, quoteVersion: initial.quote.version };
  assert.equal((await patch(accept, accessToken)).status, 200);
  setTime('2026-12-09T04:59:59Z');
  assert.equal((await getOrder(accessToken)).depositLink, originalLink);
  setTime('2026-12-09T05:00:00Z');
  assert.equal((await getOrder(accessToken)).depositLink, undefined);
  assert.equal((await patch({ action: 'depositLink', url: revisedLink, depositLinkExpiresOnTime: true })).status, 409);
  assert.equal((await patch(accept, accessToken)).status, 409);

  const revision = { action: 'quote', quote: { ...quote, expiresOn: '2026-12-10' },
    depositLink: revisedLink, depositLinkExpiresOnTime: true };
  assert.equal((await patch(revision)).status, 409);
  assert.equal((await patch({ ...revision, depositLink: originalLink, previousDepositLinkVoided: true })).status, 409);
  const renewed = await patch({ ...revision, previousDepositLinkVoided: true });
  assert.equal(renewed.status, 200);
  const { order: reissued } = await renewed.json();
  assert.equal(reissued.status, 'quoted');
  assert.notEqual(reissued.quote.version, initial.quote.version);
  assert.equal(reissued.acceptedQuoteVersion, undefined);
  assert.equal((await getOrder(accessToken)).depositLink, undefined);
  assert.equal((await patch(accept, accessToken)).status, 409);
  assert.equal((await patch({ ...accept, quoteVersion: reissued.quote.version }, accessToken)).status, 200);
  assert.equal((await getOrder(accessToken)).depositLink, revisedLink);
});

test('legacy quotes cannot take new payments without verifying the accepted economics', async () => {
  const store = createMemoryBuildStore();
  const { call, request, quote, setTime } = fixture({ store });
  const { orderId, accessToken } = await (await call('POST', request)).json();
  const query = `?id=${orderId}`;
  const patch = (body, token = adminKey) => call('PATCH', body, token, query);
  const depositLink = 'https://checkout.example.test/invoice/legacy-deposit';
  const balanceLink = 'https://checkout.example.test/invoice/legacy-balance';
  const { order: initial } = await (await patch({ action: 'quote', quote,
    depositLink, depositLinkExpiresOnTime: true })).json();
  const accept = { action: 'accept', termsAccepted: true, termsVersion: terms.version, quoteVersion: initial.quote.version };
  const entry = await store.getOrder(orderId);
  entry.order.quote.pricingVersion = 1;
  delete entry.order.quote.costVerifiedOn;
  delete entry.order.quote.payByAt;
  delete entry.order.quote.parts[0].landedCostCents;
  delete entry.order.quote.parts[0].costEvidence;
  delete entry.order.quote.costBudget;
  await store.putOrder(entry.order, entry.etag);
  assert.equal((await patch(accept, accessToken)).status, 409);
  assert.equal((await patch({ action: 'depositLink', url: depositLink, depositLinkExpiresOnTime: true })).status, 409);

  const legacy = await store.getOrder(orderId);
  Object.assign(legacy.order, {
    status: 'accepted', acceptedAt: '2026-12-07T16:00:00Z', acceptedQuoteVersion: initial.quote.version,
    termsVersion: terms.version, acceptedTerms: terms.sections,
  });
  await store.putOrder(legacy.order, legacy.etag);
  assert.equal((await (await call('GET', undefined, accessToken, query)).json()).order.depositLink, undefined);
  assert.equal((await patch({ action: 'confirmDeposit' })).status, 409);

  const paidBeforeUpdate = await store.getOrder(orderId);
  Object.assign(paidBeforeUpdate.order, { status: 'ready', depositPaidAt: '2026-12-07T17:00:00Z', balanceLink });
  await store.putOrder(paidBeforeUpdate.order, paidBeforeUpdate.etag);
  setTime('2026-12-12T12:00:00Z');
  assert.equal((await (await call('GET', undefined, accessToken, query)).json()).order.balanceLink, undefined);
  assert.equal((await patch({ action: 'confirmBalance' })).status, 409);
  const partCosts = [{ landedCostCents: 110_000, costEvidence: 'Original GPU invoice' }];
  const verify = { action: 'verifyQuoteCosts', costsVerified: true, partCosts, costBudget: quote.costBudget };
  assert.equal((await patch({ ...verify, partCosts: [{ ...partCosts[0], landedCostCents: 120_001 }] })).status, 422);
  assert.equal((await patch({ ...verify, costBudget: { ...quote.costBudget, otherCostCents: 30_000 } })).status, 422);
  const result = await patch(verify);
  assert.equal(result.status, 200);
  const { order: updated } = await result.json();
  assert.equal(updated.pricingVerified, true);
  assert.equal(updated.quote.version, initial.quote.version);
  assert.equal(updated.quote.totalCents, initial.quote.totalCents);
  assert.equal(updated.quote.costVerifiedOn, '2026-12-12');
  assert.equal((await (await call('GET', undefined, accessToken, query)).json()).order.balanceLink, balanceLink);
  assert.equal((await patch({ action: 'confirmBalance' })).status, 200);
});

test('processor references are visible only in the authorized staff order detail', async () => {
  const store = createMemoryBuildStore();
  const staff = { id: 'staff-subject', email: 'staff@example.test' };
  const owner = { id: 'owner-subject', email: 'customer@example.test' };
  const { call, request } = fixture({
    store, allowLocalAdmin: false, accessSecret: 'test-only-processor-references-secret', staffIds: [staff.id],
    checkIntakeAvailability: async () => true,
    getVerifiedCustomer: async request => {
      const role = request.headers.get('x-fixture-user');
      return role === 'staff' ? staff : role === 'owner' ? owner : null;
    },
  });
  const { orderId, accessToken } = await (await call('POST', request)).json();
  const entry = await store.getOrder(orderId);
  entry.order.checkoutAttempts = {
    deposit: { method: 'paypal', reference: 'PAYPAL-EXAMPLE', state: 'paid', url: 'https://example.test/private' },
    balance: { method: 'card-wallet', state: 'starting', amountCents: 10000 },
  };
  entry.order.staffCardPayments = { deposit: { amountCents: 5000, processorReference: 'IPOSPAYS-EXAMPLE' } };
  await store.putOrder(entry.order, entry.etag);
  const query = `?id=${orderId}`;
  const staffOrder = (await (await call('GET', undefined, undefined, query, { 'x-fixture-user': 'staff' })).json()).order;
  assert.deepEqual(staffOrder.staffCheckout, {
    deposit: { method: 'paypal', reference: 'PAYPAL-EXAMPLE', state: 'paid' },
    balance: { method: 'card-wallet', state: 'starting' },
  });
  const guestOrder = (await (await call('GET', undefined, accessToken, query)).json()).order;
  assert.equal(guestOrder.staffCheckout, undefined);
  assert.equal(guestOrder.staffCardPayments, undefined);

  const current = await store.getOrder(orderId);
  await store.putOrder({ ...current.order, customerAccountId: owner.id }, current.etag);
  const ownerOrder = (await (await call('GET', undefined, undefined, query, { 'x-fixture-user': 'owner' })).json()).order;
  assert.equal(ownerOrder.staffCheckout, undefined);
  assert.equal(ownerOrder.staffCardPayments, undefined);
});

test('shipping, eligible part conditions, dates and allowed payment hosts are checked on the server', async () => {
  const { call, request, quote, setTime } = fixture({ shippingCountries: ['HK'] });
  assert.equal((await call('POST', { ...request, postalCode: '' })).status, 400);
  const international = await call('POST', { ...request, country: 'HK', postalCode: '', allowTestedParts: false });
  assert.equal(international.status, 201);
  const { orderId, accessToken } = await international.json();
  const query = `?id=${orderId}`;
  assert.equal((await call('PATCH', { action: 'quote', quote }, adminKey, query)).status, 400);
  const newQuote = { ...quote, parts: [{ ...quote.parts[0], condition: 'new' }] };
  assert.equal((await call('PATCH', { action: 'quote', quote: { ...newQuote, shippingCents: 0 } }, adminKey, query)).status, 400);
  assert.equal((await call('PATCH', { action: 'quote', quote: newQuote, depositLink: 'https://checkout.example.test.evil.test/1',
    depositLinkExpiresOnTime: true }, adminKey, query)).status, 400);

  assert.equal((await call('PATCH', { action: 'quote', quote: newQuote }, adminKey, query)).status, 400);
  newQuote.notes = 'Shipping includes shipment coverage. Duties and taxes are due on delivery.';
  const acceptedQuote = await call('PATCH', { action: 'quote', quote: newQuote }, adminKey, query);
  const { version } = (await acceptedQuote.json()).order.quote;
  setTime('2026-12-10T13:00:00Z');
  const acceptance = { action: 'accept', termsAccepted: true, termsVersion: terms.version, quoteVersion: version };
  assert.equal((await call('PATCH', acceptance, accessToken, query)).status, 409);
  const reissue = await call('PATCH', { action: 'quote', quote: { ...newQuote, expiresOn: '2026-12-11' } }, adminKey, query);
  assert.equal(reissue.status, 200);
  assert.notEqual((await reissue.json()).order.quote.version, version);
  assert.equal((await call('PATCH', acceptance, accessToken, query)).status, 409);
});

test('quotes for international requests stay gated until the destination is configured', async () => {
  const { call, request, quote } = fixture({ shippingCountries: 'CA,broken' });
  const submitted = await call('POST', { ...request, country: 'CA', postalCode: 'A1A 1A1' });
  assert.equal(submitted.status, 201);
  const { orderId } = await submitted.json();
  const publish = await call('PATCH', { action: 'quote', quote: { ...quote, notes: 'Duties and coverage confirmed.' } }, adminKey, `?id=${orderId}`);
  assert.equal(publish.status, 422);
});

test('guest access expires and only a replacement link can restore access', async () => {
  const { call, request, setTime } = fixture();
  const { orderId, accessToken } = await (await call('POST', request)).json();
  const query = `?id=${orderId}`;
  setTime('2027-03-07T16:00:00Z');
  assert.equal((await call('GET', undefined, accessToken, query)).status, 401);
  const adminOrder = (await (await call('GET', undefined, adminKey, query)).json());
  assert.equal(adminOrder.accessToken, undefined);
  assert.equal(adminOrder.order.guestLinkExpiresAt, '2027-03-07T16:00:00.000Z');
  assert.equal((await call('POST', request)).status, 409);

  const renewed = await call('PATCH', { action: 'renewGuestLink' }, adminKey, query);
  assert.equal(renewed.status, 200);
  const { accessToken: replacement } = await renewed.json();
  assert.notEqual(replacement, accessToken);
  assert.equal((await call('GET', undefined, accessToken, query)).status, 401);
  assert.equal((await call('GET', undefined, replacement, query)).status, 200);
  assert.equal((await call('POST', request)).status, 409);
});

test('production verifies managed staff and customer ownership and rejects browser cross-origin access', async () => {
  const { call, request, quote } = fixture({
    allowLocalAdmin: false,
    accessSecret: 'test-order-secret-only-local-example',
    staffIds: ['allowed-staff-subject'],
    checkIntakeAvailability: async () => true,
    getVerifiedCustomer: async request => {
      const users = {
        owner: { id: 'owner', email: 'Customer@example.test' },
        stranger: { id: 'stranger', email: 'customer@example.test' },
        staff: { id: 'allowed-staff-subject', email: 'staff@example.test' },
      };
      return users[request.headers.get('x-fixture-user')] ?? null;
    },
  });
  const origin = 'https://store.example.test';
  const owner = { 'x-fixture-user': 'owner', Origin: origin };
  const staff = { 'x-fixture-user': 'staff', Origin: origin };
  const customerOrder = await call('POST', request, undefined, '', owner);
  assert.equal(customerOrder.status, 201);
  const { orderId, accessToken, linkedToAccount } = await customerOrder.json();
  assert.equal(linkedToAccount, true);
  assert.equal(accessToken, undefined);
  const query = `?id=${orderId}`;
  assert.equal((await call('GET', undefined, adminKey)).status, 401);
  assert.equal((await call('GET', undefined, undefined, query, { 'x-fixture-user': 'stranger' })).status, 401);
  assert.equal((await call('GET', undefined, undefined, query, { ...owner, 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  const response = await call('GET', undefined, undefined, query, owner);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cross-Origin-Resource-Policy'), 'same-origin');
  assert.equal((await response.json()).order.customerAccountId, undefined);
  assert.equal((await call('PATCH', { action: 'quote', quote }, undefined, query, { 'x-fixture-user': 'staff' })).status, 403);
  const published = await call('PATCH', { action: 'quote', quote }, undefined, query, staff);
  assert.equal(published.status, 200);
  const { version, termsVersion, termsSections, termsDigest } = (await published.json()).order.quote;
  assert.equal(termsVersion, terms.version);
  assert.deepEqual(termsSections, terms.sections);
  assert.equal(termsDigest, undefined);
  const acceptance = { action: 'accept', termsAccepted: true, termsVersion, quoteVersion: version };
  assert.equal((await call('PATCH', acceptance, undefined, query, staff)).status, 403);
  assert.equal((await call('PATCH', acceptance, accessToken, query)).status, 401);
  assert.equal((await call('PATCH', { action: 'renewGuestLink' }, undefined, query, staff)).status, 409);
  assert.equal((await call('PATCH', acceptance, undefined, query, owner)).status, 200);
});

test('pickup can collect the balance at handoff and reuse instructions at completion', async () => {
  const { call, request, quote } = fixture();
  const submitted = await call('POST', { ...request, fulfillment: 'pickup', country: 'US', postalCode: '' });
  const { orderId, accessToken } = await submitted.json();
  const query = `?id=${orderId}`;
  assert.equal((await call('PATCH', { action: 'quote', quote }, adminKey, query)).status, 400);
  const published = await call('PATCH', { action: 'quote', quote: { ...quote, shippingCents: 0,
    costBudget: { ...quote.costBudget, shippingCostCents: 0 } },
    depositLink: 'https://checkout.example.test/invoice/deposit', depositLinkExpiresOnTime: true }, adminKey, query);
  const quoteVersion = (await published.json()).order.quote.version;
  assert.equal((await call('PATCH', { action: 'accept', termsAccepted: true, termsVersion: terms.version, quoteVersion }, accessToken, query)).status, 200);
  assert.equal((await call('PATCH', { action: 'confirmDeposit' }, adminKey, query)).status, 200);
  assert.equal((await call('PATCH', { action: 'uploadPhoto', name: 'Finished tower', data: png }, adminKey, query)).status, 200);
  const pickupDetails = 'Collect at the Swartz Creek showroom.';
  assert.equal((await call('PATCH', { action: 'ready', testSummary: 'Stability tests passed.', pickupDetails }, adminKey, query)).status, 200);
  const ready = (await (await call('GET', undefined, accessToken, query)).json()).order;
  assert.equal(ready.pickupDetails, pickupDetails);
  assert.equal(ready.balanceLink, undefined);
  assert.equal((await call('PATCH', { action: 'confirmBalance' }, adminKey, query)).status, 200);
  assert.equal((await call('PATCH', { action: 'complete' }, adminKey, query)).status, 200);
});
