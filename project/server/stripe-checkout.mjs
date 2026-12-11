import { createHmac, timingSafeEqual } from 'node:crypto';

const methodTypes = new Map([
  ['card-wallet', 'card'],
  ['cash-app', 'cashapp'],
]);
const supportedEvents = new Set([
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed',
  'checkout.session.expired',
]);
const sessionPrefix = /^cs_(test|live)_[A-Za-z0-9]{4,240}$/;
const requestId = /^[A-Za-z0-9_-]{1,120}$/;
const webhookBodyLimit = 512_000;
const supportsAmount = cents => Number.isSafeInteger(cents) && cents >= 50 && cents <= 99_999_999;

class StripeCheckoutError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = 'StripeCheckoutError';
    this.status = status;
  }
}

function safeHttpsUrl(input, hostname, pathPrefix) {
  try {
    const url = new URL(input);
    if (url.protocol === 'https:' && url.hostname === hostname && !url.port &&
      !url.username && !url.password && url.pathname.startsWith(pathPrefix)) return url.href;
  } catch {
    return undefined;
  }
  return undefined;
}

function callbackUrl(input) {
  try {
    const url = new URL(input);
    const loopback = url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if ((url.protocol === 'https:' || loopback) && !url.username && !url.password && !url.hash) return url;
  } catch {
    throw new StripeCheckoutError('The checkout return address is unavailable.');
  }
  throw new StripeCheckoutError('The checkout return address is unavailable.');
}

function expectedPayment({ orderId, attemptId, phase, amountCents, currency }) {
  if (typeof orderId !== 'string' || !requestId.test(orderId) || typeof attemptId !== 'string' ||
    !requestId.test(attemptId) || !['deposit', 'balance'].includes(phase) || !supportsAmount(amountCents) ||
    typeof currency !== 'string' || currency.toLowerCase() !== 'usd') {
    throw new StripeCheckoutError('This payment amount or order is invalid.', 400);
  }
  return { orderId, attemptId, phase, amountCents, currency: 'usd' };
}

function matchingMetadata(metadata, payment) {
  return metadata?.order_id === payment.orderId &&
    metadata?.attempt_id === payment.attemptId && metadata?.phase === payment.phase;
}

export function createStripeCheckoutProvider({ secretKey, webhookSecret, fetchImpl = globalThis.fetch, clock = () => new Date() } = {}) {
  const key = typeof secretKey === 'string' ? secretKey.trim() : '';
  if (!/^[sr]k_(test|live)_[A-Za-z0-9]+$/.test(key)) return null;
  const live = key.includes('_live_');

  async function request(path, { form, idempotencyKey, method = form ? 'POST' : 'GET' } = {}) {
    const headers = { Authorization: `Bearer ${key}`, Accept: 'application/json', 'Stripe-Version': '2026-11-18.endive' };
    if (form) headers['Content-Type'] = 'application/x-www-form-urlencoded';
    if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
    let response;
    try {
      response = await fetchImpl(`https://api.stripe.com/v1${path}`, {
        method, headers, body: form, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new StripeCheckoutError('Stripe is temporarily unavailable.');
    }
    if (!response.ok) throw new StripeCheckoutError('Stripe could not process this checkout request.');
    const result = await response.json().catch(() => null);
    if (!result || typeof result !== 'object') throw new StripeCheckoutError('Stripe returned an unexpected response.');
    return result;
  }

  function sessionPath(reference) {
    const match = typeof reference === 'string' && sessionPrefix.exec(reference);
    if (!match || live !== (match[1] === 'live')) throw new StripeCheckoutError('The Stripe checkout reference is invalid.');
    return `/checkout/sessions/${reference}`;
  }

  function assertSession(session, reference, payment) {
    if (session.object !== 'checkout.session' || session.id !== reference || session.livemode !== live ||
      session.mode !== 'payment' || session.client_reference_id !== payment.orderId ||
      !matchingMetadata(session.metadata, payment) || session.currency !== payment.currency || session.amount_total !== payment.amountCents) {
      throw new StripeCheckoutError('The payment returned by Stripe does not match this order.');
    }
  }

  async function loadSession(reference, payment) {
    const query = new URLSearchParams({ 'expand[]': 'payment_intent.latest_charge' });
    const session = await request(`${sessionPath(reference)}?${query}`);
    assertSession(session, reference, payment);
    return session;
  }

  function paymentResult(session, payment) {
    const intent = session.payment_intent;
    if (session.status === 'complete' && session.payment_status === 'paid') {
      const charge = intent?.latest_charge;
      if (intent?.object !== 'payment_intent' || intent.livemode !== live || intent.status !== 'succeeded' ||
        !matchingMetadata(intent.metadata, payment) || intent.currency !== payment.currency || intent.amount_received !== payment.amountCents ||
        charge?.object !== 'charge' || charge.livemode !== live || charge.paid !== true || charge.captured !== true ||
        charge.payment_intent !== intent.id || charge.currency !== payment.currency || charge.amount_captured !== payment.amountCents ||
        charge.amount_refunded !== 0 || charge.disputed !== false) {
        throw new StripeCheckoutError('The Stripe payment needs merchant review.');
      }
      const date = new Date(charge.created * 1000);
      const receipt = safeHttpsUrl(charge.receipt_url, 'pay.stripe.com', '/receipts/');
      return {
        status: 'paid',
        ...(Number.isInteger(charge.created) && Number.isFinite(+date) ? { paidAt: date.toISOString() } : {}),
        ...(receipt ? { receiptUrl: receipt } : {}),
      };
    }
    if (session.status === 'expired' && session.payment_status === 'unpaid' &&
      (!intent || ['canceled', 'requires_payment_method'].includes(intent.status))) return { status: 'retry' };
    return { status: 'pending' };
  }

  async function create(options) {
    const { method, customerEmail, returnUrl, cancelUrl, expiresAt } = options;
    const payment = expectedPayment(options);
    const type = methodTypes.get(method);
    if (!type) throw new StripeCheckoutError('Choose an available checkout method.', 400);
    const success = callbackUrl(returnUrl);
    const back = callbackUrl(cancelUrl);
    if (success.origin !== back.origin) throw new StripeCheckoutError('The checkout return addresses do not match.');
    if (expiresAt !== undefined && (!Number.isSafeInteger(expiresAt) || expiresAt * 1000 - clock().getTime() < 30 * 60 * 1000)) {
      throw new StripeCheckoutError('There is not enough time left before the quote expires to open this checkout.', 409);
    }

    const form = new URLSearchParams({
      mode: 'payment',
      ui_mode: 'hosted_page',
      client_reference_id: payment.orderId,
      success_url: success.href,
      cancel_url: back.href,
      'adaptive_pricing[enabled]': 'false',
      'payment_method_types[0]': type,
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': payment.currency,
      'line_items[0][price_data][unit_amount]': String(payment.amountCents),
      'line_items[0][price_data][product_data][name]': payment.phase === 'deposit' ? 'Custom PC deposit' : 'Custom PC remaining balance',
      'payment_intent_data[capture_method]': 'automatic',
    });
    if (customerEmail) form.set('customer_email', customerEmail);
    if (expiresAt !== undefined) form.set('expires_at', String(expiresAt));
    const association = { order_id: payment.orderId, attempt_id: payment.attemptId, phase: payment.phase };
    for (const [field, value] of Object.entries(association)) {
      form.set(`metadata[${field}]`, value);
      form.set(`payment_intent_data[metadata][${field}]`, value);
    }

    const session = await request('/checkout/sessions', { form, idempotencyKey: `upgpc-session-${payment.attemptId}` });
    sessionPath(session.id);
    assertSession(session, session.id, payment);
    const url = safeHttpsUrl(session.url, 'checkout.stripe.com', '/c/pay/');
    if (session.status !== 'open' || !url || new URL(url).pathname !== `/c/pay/${session.id}` ||
      (expiresAt !== undefined && session.expires_at !== expiresAt)) {
      throw new StripeCheckoutError('Stripe could not start this checkout.');
    }
    return { reference: session.id, url };
  }

  async function settle(options) {
    const payment = expectedPayment(options);
    return paymentResult(await loadSession(options.reference, payment), payment);
  }

  async function cancel(options) {
    const payment = expectedPayment(options);
    const session = await loadSession(options.reference, payment);
    if (session.status !== 'open') return paymentResult(session, payment);

    try {
      await request(`${sessionPath(options.reference)}/expire`, {
        method: 'POST', idempotencyKey: `upgpc-expire-${payment.attemptId}`,
      });
    } catch (error) {
      // The customer may have completed payment while the expiration request was in flight.
      const current = await loadSession(options.reference, payment);
      if (current.status === 'open') throw error;
      return paymentResult(current, payment);
    }
    return settle(options);
  }

  function readWebhook({ signature, rawBody, now = new Date() }) {
    if (!webhookSecret || typeof signature !== 'string' || signature.length > 4096 ||
      !(typeof rawBody === 'string' || Buffer.isBuffer(rawBody)) || Buffer.byteLength(rawBody) > webhookBodyLimit) {
      throw new StripeCheckoutError('Invalid Stripe notification.', 400);
    }
    const fields = signature.split(',').map(part => part.trim());
    const timestamps = fields.filter(part => /^t=\d{1,12}$/.test(part));
    const timestamp = timestamps.length === 1 ? timestamps[0].slice(2) : '';
    if (!timestamp || Math.abs(now.getTime() / 1000 - Number(timestamp)) > 300) {
      throw new StripeCheckoutError('Invalid Stripe notification.', 400);
    }
    const expected = createHmac('sha256', webhookSecret).update(`${timestamp}.`).update(rawBody).digest();
    const signatures = fields.filter(part => /^v1=[a-f0-9]{64}$/.test(part));
    if (!signatures.some(value => timingSafeEqual(expected, Buffer.from(value.slice(3), 'hex')))) {
      throw new StripeCheckoutError('Invalid Stripe notification.', 400);
    }

    let event;
    try {
      event = JSON.parse(rawBody.toString());
    } catch {
      throw new StripeCheckoutError('Invalid Stripe notification.', 400);
    }
    if (event?.object !== 'event' || event.livemode !== live || !supportedEvents.has(event.type)) return null;
    const session = event.data?.object;
    const { order_id: orderId, attempt_id: attemptId, phase } = session?.metadata ?? {};
    if (session?.object !== 'checkout.session' || session.livemode !== live || !sessionPrefix.test(session.id ?? '') ||
      !requestId.test(orderId ?? '') || !requestId.test(attemptId ?? '') || !['deposit', 'balance'].includes(phase)) return null;
    // The event only identifies a pending attempt. Confirm payment through the Stripe API before applying it.
    return { reference: session.id, orderId, attemptId, phase };
  }

  async function webhook(request) {
    const signature = request.headers.get('stripe-signature');
    if (!webhookSecret || !signature || !request.body || Number(request.headers.get('content-length')) > webhookBodyLimit) {
      throw new StripeCheckoutError('Invalid Stripe notification.', 400);
    }
    const reader = request.body.getReader();
    const chunks = [];
    let length = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > webhookBodyLimit) {
        await reader.cancel().catch(() => {});
        throw new StripeCheckoutError('Stripe notification is too large.', 413);
      }
      chunks.push(value);
    }
    return readWebhook({ signature, rawBody: Buffer.concat(chunks, length) });
  }

  return { methods: [...methodTypes.keys()], supportsAmount, minimumDepositWindowMs: 32 * 60 * 1000, create, settle, cancel, webhook };
}
