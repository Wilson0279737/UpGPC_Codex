import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { isSameOriginRequest, privateResponseHeaders, quoteHasCurrentPricing, quoteHasVerifiedPricing, verifyGuestOrderAccess } from './custom-build.mjs';

const currency = 'USD';
const phaseStatus = { deposit: 'accepted', balance: 'ready' };
const paidStatus = { deposit: 'deposit_paid', balance: 'paid' };
const receiptHosts = new Set(['pay.stripe.com', 'paypal.com', 'www.paypal.com', 'www.sandbox.paypal.com', 'pay.ipospays.com']);
const idPattern = /^[a-f\d]{24}$/;

class CheckoutError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function fail(status, message) { throw new CheckoutError(status, message); }
function json(value, status = 200) { return Response.json(value, { status, headers: privateResponseHeaders }); }

function sameValue(a, b) {
  return typeof a === 'string' && typeof b === 'string' && a.length === b.length &&
    Buffer.byteLength(a) === Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

async function readAction(request) {
  if (!isSameOriginRequest(request, { requireProof: true })) fail(403, 'Submit payment actions from the shop website.');
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') fail(415, 'Send a JSON payment request.');
  if (!request.body || Number(request.headers.get('content-length')) > 2048) fail(413, 'The payment request is too large or empty.');
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.byteLength) > 2048) { await reader.cancel(); fail(413, 'The payment request is too large.'); }
    chunks.push(value);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { fail(400, 'Send a valid payment request.'); }
}

function getPhase(order) {
  if (!order.quote || !order.acceptedAt || order.acceptedQuoteVersion !== order.quote.version) return null;
  if (order.status === 'accepted' && !order.depositLink) return 'deposit';
  if (order.status === 'ready' && !order.balanceLink) return 'balance';
  return null;
}

function amountFor(order, phase) {
  const { depositCents, totalCents } = order.quote;
  const cents = phase === 'deposit' ? depositCents : totalCents - depositCents;
  if (!Number.isSafeInteger(cents) || cents <= 0) fail(409, 'The accepted quote has no valid payment amount. Contact the shop.');
  return cents;
}

function attemptView(attempt, canCancel) {
  return attempt ? { id: attempt.id, method: attempt.method, url: attempt.url, reference: attempt.reference, presentation: attempt.presentation, canCancel } : null;
}

function verifiedReceipt(url) {
  if (!URL.canParse(url)) return undefined;
  const parsed = new URL(url);
  return parsed.protocol === 'https:' && !parsed.username && !parsed.password && !parsed.port && receiptHosts.has(parsed.hostname) ? parsed.href : undefined;
}

export function createCheckoutHandler({ store, providers, origin, accessSecret, getCustomer = async () => null, test = false, clock = () => new Date() }) {
  const providerFor = method => Object.values(providers).find(provider => provider.methods.includes(method));
  const stateFor = (id, attempt) => createHmac('sha256', accessSecret).update(`checkout-return:${id}:${attempt.id}`).digest('base64url');

  function checkoutInfo(order) {
    const phase = getPhase(order);
    if (!phase || order.request.fulfillment !== 'pickup') return { phase: null, methods: [] };
    const attempt = order.checkoutAttempts?.[phase];
    const now = clock();
    const pricingExpired = phase === 'deposit' && !quoteHasCurrentPricing(order.quote, now);
    const priceNeedsReview = !quoteHasVerifiedPricing(order.quote);
    const canCancel = attempt?.state === 'open' && typeof providerFor(attempt.method)?.cancel === 'function';
    const cents = amountFor(order, phase);
    if (pricingExpired || priceNeedsReview) {
      if (!attempt || ['paid', 'retry'].includes(attempt.state)) fail(409, 'Your quote needs a price update. Contact the shop before paying.');
      return { phase, amountCents: cents, methods: [], attempt: attemptView({ ...attempt, url: undefined }, canCancel), pricingExpired: true, test };
    }
    const timeLeft = Date.parse(order.quote.payByAt) - now.getTime();
    const methods = Object.values(providers).flatMap(provider => provider.methods.filter(method => {
      const mayOpen = phase !== 'deposit' || timeLeft >= (provider.minimumDepositWindowMs ?? 0);
      return (!provider.supportsAmount || provider.supportsAmount(cents)) &&
        (attempt?.state === 'open' ? attempt.method === method : mayOpen && (!attempt || attempt.state === 'retry' || attempt.method === method));
    }).map(id => ({ id, ...(id === 'venmo' ? { venmoClient: provider.venmoClient } : {}) })));
    return { phase, amountCents: cents, methods, attempt: attempt?.state !== 'retry' ? attemptView(attempt, canCancel) : null, test,
      ...(phase === 'deposit' ? { payByAt: order.quote.payByAt } : {}) };
  }

  function providerInput(order, attempt) {
    const state = `${order.id}.${attempt.id}.${stateFor(order.id, attempt)}`;
    const result = new URL('/custom-build/checkout', origin);
    result.searchParams.set('state', state);
    result.searchParams.set('result', 'complete');
    const cancel = new URL(result);
    cancel.searchParams.set('result', 'cancel');
    return { method: attempt.method, orderId: order.id, attemptId: attempt.id, phase: attempt.phase, amountCents: attempt.amountCents,
      currency, customerEmail: order.request.email, fulfillment: order.request.fulfillment, country: order.request.country,
      postalCode: order.request.postalCode, returnUrl: result.href, cancelUrl: cancel.href, reference: attempt.reference,
      ...(attempt.phase === 'deposit' ? {
        payByAt: order.quote.payByAt,
        expiresAt: Math.floor(Math.min(Date.parse(order.quote.payByAt), Date.parse(attempt.startedAt) + 2 * 60 * 60 * 1000) / 1000),
        allowCapture: quoteHasCurrentPricing(order.quote, clock()),
      } : { allowCapture: quoteHasVerifiedPricing(order.quote) }),
    };
  }

  async function authorize(request, id) {
    if (!idPattern.test(id ?? '')) fail(404, 'This checkout is unavailable. Open it from your order.');
    const entry = await store.getOrder(id);
    const customer = await getCustomer(request);
    if (!entry || (!(customer && entry.order.customerAccountId === customer.id) &&
      !verifyGuestOrderAccess(entry.order, request.headers.get('authorization')?.match(/^Bearer ([a-zA-Z0-9_-]{43})$/)?.[1], accessSecret, clock()))) {
      fail(404, 'This checkout is unavailable. Open it from your order.');
    }
    return entry;
  }

  async function start(entry, requestedMethod) {
    let { order, etag } = entry;
    const info = checkoutInfo(order);
    const phase = info.phase;
    const method = info.methods.find(method => method.id === requestedMethod)?.id;
    if (!phase || !method) fail(409, 'This payment method is unavailable for the current order. Refresh checkout.');
    let attempt = order.checkoutAttempts?.[phase];
    if (attempt?.reference && attempt.state !== 'retry') return json(info);
    if (!attempt || attempt.state === 'retry') {
      if (phase === 'deposit' && !quoteHasCurrentPricing(order.quote, clock())) fail(409, 'The quote has expired. Ask the shop for an updated quote.');
      const prior = attempt;
      attempt = { id: randomUUID(), method, phase, amountCents: info.amountCents, quoteVersion: order.quote.version, state: 'starting', startedAt: clock().toISOString() };
      if (prior) order.checkoutHistory = [...(order.checkoutHistory ?? []), { id: prior.id, phase, method: prior.method, reference: prior.reference, state: prior.state }].slice(-20);
      order.checkoutAttempts = { ...order.checkoutAttempts, [phase]: attempt };
      if (!await store.putOrder(order, etag)) fail(409, 'Checkout changed in another tab. Refresh and try again.');
      ({ order, etag } = await store.getOrder(order.id));
      attempt = order.checkoutAttempts[phase];
    }
    if (attempt.method !== method || attempt.state !== 'starting' || phaseStatus[phase] !== order.status) fail(409, 'Checkout changed. Refresh and try again.');
    const checkout = await providerFor(method).create(providerInput(order, attempt));
    if (!checkout?.reference || (!checkout.url && checkout.presentation !== 'venmo-sdk')) fail(502, 'The payment provider could not open checkout. Try again.');
    Object.assign(attempt, { reference: checkout.reference, url: checkout.url, presentation: checkout.presentation, state: 'open' });
    if (!await store.putOrder(order, etag)) {
      const existing = (await store.getOrder(order.id))?.order;
      if (existing?.checkoutAttempts?.[phase]?.id !== attempt.id || existing.checkoutAttempts[phase].reference !== checkout.reference) {
        fail(409, 'Checkout changed. Refresh before paying.');
      }
      return json(checkoutInfo(existing));
    }
    return json(checkoutInfo(order));
  }

  async function settle(entry, phase, expectedId, close = false) {
    let { order, etag } = entry;
    const attempt = order.checkoutAttempts?.[phase];
    if (!attempt || attempt.id !== expectedId) fail(404, 'This checkout session is no longer available.');
    if (attempt.state === 'paid') return { status: 'paid' };
    if (attempt.state === 'retry') return { status: 'retry' };
    if (attempt.state === 'starting' && !attempt.reference && phase === 'deposit' && !quoteHasCurrentPricing(order.quote, clock())) {
      attempt.state = 'retry';
      if (!await store.putOrder(order, etag)) fail(409, 'Checkout changed. Check the payment again.');
      return { status: 'retry' };
    }
    if (attempt.state !== 'open' || !attempt.reference) return { status: 'pending' };
    if (getPhase(order) !== phase || order.quote.version !== attempt.quoteVersion || amountFor(order, phase) !== attempt.amountCents) {
      fail(409, 'This order changed. Contact the shop before paying again.');
    }
    const provider = providerFor(attempt.method);
    if (!provider) fail(503, 'This payment provider is unavailable. Contact the shop before paying again.');
    if (close && !provider.cancel) fail(409, 'Check payment status with the provider or contact the shop to switch methods.');
    const input = providerInput(order, attempt);
    const result = await (close ? provider.cancel(input) : provider.settle(input));
    if (result.status !== 'paid' && result.status !== 'retry') return { status: 'pending' };
    for (let pass = 0; pass < 3; pass++) {
      const current = order.checkoutAttempts?.[phase];
      if (current?.id !== expectedId) fail(409, 'Checkout changed. Contact the shop before paying again.');
      if (current.state === 'paid') return { status: 'paid' };
      if (current.state === 'retry' && result.status === 'retry') return { status: 'retry' };
      if (getPhase(order) !== phase || order.quote.version !== attempt.quoteVersion || amountFor(order, phase) !== attempt.amountCents) {
        fail(409, 'This order changed. Contact the shop before paying again.');
      }
      current.state = result.status;
      if (result.status === 'paid') {
        const timestamp = Number.isFinite(Date.parse(result.paidAt)) ? new Date(result.paidAt).toISOString() : clock().toISOString();
        const receipt = verifiedReceipt(result.receiptUrl);
        current.paidAt = timestamp;
        order[phase === 'deposit' ? 'depositPaidAt' : 'balancePaidAt'] = timestamp;
        if (receipt) order[phase === 'deposit' ? 'depositReceiptLink' : 'balanceReceiptLink'] = receipt;
        order.status = paidStatus[phase];
        order.updatedAt = clock().toISOString();
      }
      if (await store.putOrder(order, etag)) return { status: result.status };
      const latest = await store.getOrder(order.id);
      if (!latest) fail(409, 'The order changed. Contact the shop.');
      ({ order, etag } = latest);
    }
    fail(409, 'Payment confirmation is being updated. Try checking again.');
  }

  async function completeReturn(body) {
    const parsed = /^([a-f\d]{24})\.([a-f\d-]{36})\.([a-zA-Z0-9_-]{43})$/.exec(body.state ?? '');
    if (!parsed || !sameValue(parsed[3], stateFor(parsed[1], { id: parsed[2] }))) fail(404, 'This payment return is unavailable. Open your original order.');
    const entry = await store.getOrder(parsed[1]);
    const attempt = Object.values(entry?.order.checkoutAttempts ?? {}).find(value => value.id === parsed[2]);
    if (!entry || !attempt || clock().getTime() - Date.parse(attempt.startedAt) > 48 * 60 * 60 * 1000) fail(404, 'This payment return has expired. Open your original order.');
    return json(await settle(entry, attempt.phase, attempt.id));
  }

  async function receiveWebhook(request, providerName) {
    const provider = providers[providerName];
    if (request.method !== 'POST' || !provider?.webhook) fail(404, 'This payment endpoint is unavailable.');
    const event = await provider.webhook(request);
    if (!event) return json({ received: true });
    const entry = idPattern.test(event.orderId ?? '') ? await store.getOrder(event.orderId) : null;
    const attempt = entry?.order.checkoutAttempts?.[event.phase];
    if (attempt?.id === event.attemptId && attempt.reference === event.reference && provider.methods.includes(attempt.method)) {
      await settle(entry, event.phase, attempt.id);
    }
    return json({ received: true });
  }

  return async request => {
    try {
      const url = new URL(request.url);
      if (!origin || url.origin !== origin || typeof accessSecret !== 'string' || accessSecret.length < 24 || !Object.keys(providers).length) {
        fail(503, 'Online checkout is unavailable. Contact the shop for help with payment.');
      }
      const hook = /^\/api\/build-checkout\/webhooks\/(stripe|paypal)$/.exec(url.pathname);
      if (hook) return await receiveWebhook(request, hook[1]);
      if (!isSameOriginRequest(request)) fail(403, 'Open checkout from the shop website.');
      if (request.method === 'GET') return json(checkoutInfo((await authorize(request, url.searchParams.get('id'))).order));
      if (request.method !== 'POST') fail(405, 'This payment request method is unavailable.');
      const body = await readAction(request);
      if (body?.action === 'return') return await completeReturn(body);
      const entry = await authorize(request, url.searchParams.get('id'));
      if (body?.action === 'start') return await start(entry, body.method);
      if (body?.action === 'verify' || body?.action === 'close') {
        const attempt = Object.values(entry.order.checkoutAttempts ?? {}).find(attempt => attempt.id === body.attemptId);
        if (!attempt) return json({ status: 'unavailable' });
        if (body.reference && attempt.reference !== body.reference) fail(409, 'This payment session changed. Refresh your order.');
        return json(await settle(entry, attempt.phase, attempt.id, body.action === 'close'));
      }
      fail(400, 'Choose an available payment action.');
    } catch (error) {
      if (error instanceof CheckoutError) return json({ error: error.message }, error.status);
      if (Number.isInteger(error?.status) && error.status >= 400 && error.status < 500) return json({ error: 'The payment provider rejected this request. Return to your order before trying again.' }, error.status);
      console.error('Build checkout request failed:', error?.name);
      return json({ error: 'Payment could not be confirmed. Check your order before trying again.' }, 502);
    }
  };
}
