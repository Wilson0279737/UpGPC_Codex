import { createHash } from 'node:crypto';

const paypalHosts = {
  sandbox: { api: 'https://api-m.sandbox.paypal.com', checkout: 'www.sandbox.paypal.com' },
  live: { api: 'https://api-m.paypal.com', checkout: 'www.paypal.com' },
};
const providerId = /^[A-Z0-9]{1,36}$/;
const merchantIdPattern = /^[A-Z0-9]{13}$/;
const orderKey = /^[a-zA-Z0-9_-]{1,48}$/;
const unpaidCaptureStatuses = new Set(['DECLINED', 'FAILED', 'DENIED']);
const webhookEvents = new Set(['CHECKOUT.ORDER.APPROVED', 'PAYMENT.CAPTURE.COMPLETED', 'PAYMENT.CAPTURE.DENIED']);
const webhookLimit = 128 * 1024;

class PayPalError extends Error {
  constructor(status, detail) {
    super('PayPal could not confirm this checkout.');
    this.status = status;
    this.detail = detail;
  }
}

function requestId(attempt, operation) {
  return createHash('sha256').update(`${operation}:${attempt}`).digest('hex').slice(0, 32);
}

function paymentDetails({ orderId, attemptId, phase, amountCents, currency }) {
  if (![orderId, attemptId, phase].every(value => typeof value === 'string' && orderKey.test(value)) ||
    !['USD', 'usd'].includes(currency) || !Number.isSafeInteger(amountCents) || amountCents <= 0 || amountCents > 999999999999) {
    throw new PayPalError();
  }
  const customId = `${orderId}:${phase}:${attemptId}`;
  if (customId.length > 127) throw new PayPalError();
  const amount = `${Math.floor(amountCents / 100)}.${String(amountCents % 100).padStart(2, '0')}`;
  return { customId, amount };
}

function matchesAmount(amount, expected) {
  return amount?.currency_code === 'USD' && typeof amount.value === 'string' &&
    /^\d+(?:\.\d{1,2})?$/.test(amount.value) && Number(amount.value) === Number(expected);
}

function callbackUrl(value) {
  if (typeof value !== 'string' || !URL.canParse(value)) throw new PayPalError();
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password) throw new PayPalError();
  return url.href;
}

function checkoutUrl(links, hostname, reference) {
  if (!Array.isArray(links)) throw new PayPalError();
  for (const link of links) {
    if (!['approve', 'payer-action'].includes(link?.rel) || (link.method && link.method !== 'GET') ||
      typeof link.href !== 'string' || !URL.canParse(link.href)) continue;
    const url = new URL(link.href);
    if (url.protocol === 'https:' && url.host === hostname && !url.username && !url.password &&
      url.pathname === '/checkoutnow' && url.searchParams.getAll('token').length === 1 &&
      url.searchParams.get('token') === reference) return url.href;
  }
  throw new PayPalError();
}

function verifyOrder(order, payment, expected, merchantId) {
  const unit = order?.purchase_units?.[0];
  if (order?.id !== payment.reference || order.intent !== 'CAPTURE' || order.purchase_units?.length !== 1 ||
    unit?.reference_id !== payment.attemptId || unit.custom_id !== expected.customId ||
    !matchesAmount(unit.amount, expected.amount) || !merchantIdPattern.test(unit.payee?.merchant_id ?? '') ||
    (merchantId && unit.payee.merchant_id !== merchantId)) throw new PayPalError();
  return unit;
}

function settlementStatus(unit, expected) {
  const captures = unit.payments?.captures ?? [];
  if (!Array.isArray(captures) || captures.length > 1) throw new PayPalError();
  const [capture] = captures;
  if (!capture) return { status: 'pending' };
  if (!providerId.test(capture.id ?? '') || !matchesAmount(capture.amount, expected.amount) ||
    (capture.custom_id !== undefined && capture.custom_id !== expected.customId)) throw new PayPalError();
  if (unpaidCaptureStatuses.has(capture.status)) return { status: 'retry' };
  if (capture.status !== 'COMPLETED' || capture.final_capture !== true) return { status: 'pending' };
  const paidAt = new Date(capture.create_time);
  return Number.isNaN(+paidAt) ? { status: 'paid' } : { status: 'paid', paidAt: paidAt.toISOString() };
}

function matchesShipping(address, country, postalCode) {
  const normalize = value => String(value ?? '').replace(/[\s-]/g, '').toUpperCase();
  if (!address?.address_line_1 || address.country_code !== country) return false;
  if (!postalCode) return true;
  const expected = normalize(postalCode);
  const actual = normalize(address.postal_code);
  if (country === 'US' && /^\d{5}$/.test(expected) && /^\d{9}$/.test(actual)) return actual.startsWith(expected);
  return actual === expected;
}

async function readWebhookBody(request) {
  if (request.method !== 'POST' || !request.body || Number(request.headers.get('content-length')) > webhookLimit ||
    request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new PayPalError(400);
  }
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > webhookLimit) {
      await reader.cancel();
      throw new PayPalError(413);
    }
    chunks.push(value);
  }
  try {
    const raw = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(Buffer.concat(chunks, size));
    const event = JSON.parse(raw);
    if (!event || typeof event !== 'object' || Array.isArray(event)) throw new PayPalError(400);
    return { raw, event };
  } catch {
    throw new PayPalError(400);
  }
}

function webhookHeaders(headers, environment) {
  const authAlgo = headers.get('paypal-auth-algo');
  const certUrl = headers.get('paypal-cert-url');
  const transmissionId = headers.get('paypal-transmission-id');
  const transmissionSig = headers.get('paypal-transmission-sig');
  const transmissionTime = headers.get('paypal-transmission-time');
  if (!/^[A-Za-z0-9]{1,100}$/.test(authAlgo ?? '') || !certUrl || certUrl.length > 500 || !URL.canParse(certUrl) ||
    !/^[A-Za-z0-9_-]{1,50}$/.test(transmissionId ?? '') || !/^[A-Za-z0-9+/]{1,498}={0,2}$/.test(transmissionSig ?? '') ||
    !transmissionTime || transmissionTime.length > 100 || !Number.isFinite(Date.parse(transmissionTime))) throw new PayPalError(400);
  const certificate = new URL(certUrl);
  const suffix = environment === 'sandbox' ? '.sandbox.paypal.com' : '.paypal.com';
  if (certificate.protocol !== 'https:' || ![`api${suffix}`, `api-m${suffix}`].includes(certificate.host) ||
    certificate.username || certificate.password || certificate.search || certificate.hash ||
    !/^\/v1\/notifications\/certs\/[A-Za-z0-9_-]+$/.test(certificate.pathname)) throw new PayPalError(400);
  return {
    auth_algo: authAlgo, cert_url: certUrl, transmission_id: transmissionId,
    transmission_sig: transmissionSig, transmission_time: transmissionTime,
  };
}

export function createPayPalCheckoutProvider({
  clientId, clientSecret, environment = 'sandbox', merchantId, webhookId, enableVenmo = false, fetchImpl = globalThis.fetch, clock = () => new Date(),
} = {}) {
  const hosts = Object.hasOwn(paypalHosts, environment) ? paypalHosts[environment] : null;
  if (!clientId || !clientSecret || !hosts || (merchantId && !merchantIdPattern.test(merchantId))) return null;
  const methods = enableVenmo === true ? ['paypal', 'venmo'] : ['paypal'];

  async function request(path, options) {
    try {
      const response = await fetchImpl(`${hosts.api}${path}`, {
        ...options, redirect: 'error', signal: AbortSignal.timeout(10000),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new PayPalError(response.status, data?.details?.[0]?.issue);
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new PayPalError();
      return data;
    } catch (error) {
      if (error instanceof PayPalError) throw error;
      throw new PayPalError();
    }
  }

  async function authenticate() {
    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const data = await request('/v1/oauth2/token', {
      method: 'POST',
      headers: { Authorization: `Basic ${credentials}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
    });
    if (data.token_type !== 'Bearer' || typeof data.access_token !== 'string' || !/^[!-~]+$/.test(data.access_token)) {
      throw new PayPalError();
    }
    return { Authorization: `Bearer ${data.access_token}`, Accept: 'application/json' };
  }

  async function create(payment) {
    const { method, attemptId, phase, returnUrl, cancelUrl, fulfillment, country } = payment;
    if (!methods.includes(method) || (method === 'venmo' && country !== 'US')) throw new PayPalError();
    const expected = paymentDetails(payment);
    const context = { shipping_preference: fulfillment === 'shipping' ? 'GET_FROM_FILE' : 'NO_SHIPPING' };
    if (method === 'paypal') {
      context.return_url = callbackUrl(returnUrl);
      context.cancel_url = callbackUrl(cancelUrl);
      context.user_action = 'PAY_NOW';
    }
    const data = await request('/v2/checkout/orders', {
      method: 'POST',
      headers: {
        ...await authenticate(), 'Content-Type': 'application/json',
        'PayPal-Request-Id': requestId(expected.customId, 'create'), Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [{
          reference_id: attemptId,
          custom_id: expected.customId,
          description: phase === 'deposit' ? 'Custom PC build deposit' : 'Custom PC build balance',
          amount: { currency_code: 'USD', value: expected.amount },
          ...(merchantId ? { payee: { merchant_id: merchantId } } : {}),
        }],
        payment_source: { [method]: { experience_context: context } },
      }),
    });
    if (typeof data.id !== 'string' || !providerId.test(data.id)) throw new PayPalError();
    if (method === 'venmo') return { reference: data.id, presentation: 'venmo-sdk' };
    return { reference: data.id, url: checkoutUrl(data.links, hosts.checkout, data.id) };
  }

  async function settle(payment) {
    const { reference, method, fulfillment, country, postalCode } = payment;
    if (typeof reference !== 'string' || !providerId.test(reference) || (method && !methods.includes(method))) {
      throw new PayPalError();
    }
    const expected = paymentDetails(payment);
    const headers = await authenticate();
    const orderPath = `/v2/checkout/orders/${reference}`;
    const detailsPath = `${orderPath}?fields=payment_source`;
    const order = await request(detailsPath, { headers });
    const unit = verifyOrder(order, payment, expected, merchantId);
    if (order.status === 'VOIDED') return { status: 'retry' };
    if (order.status !== 'APPROVED' && order.status !== 'COMPLETED') return { status: 'pending' };
    if (method && !order.payment_source?.[method]) throw new PayPalError();
    if (fulfillment === 'shipping' && !matchesShipping(unit.shipping?.address, country, postalCode)) {
      // An approved order with the wrong destination must never be captured.
      throw new PayPalError();
    }
    if (order.status === 'COMPLETED' || unit.payments?.captures?.length > 0) return settlementStatus(unit, expected);
    if (payment.allowCapture === false || (payment.payByAt && Date.parse(payment.payByAt) <= clock().getTime())) return { status: 'pending' };

    try {
      await request(`${orderPath}/capture`, {
        method: 'POST',
        headers: {
          ...headers, 'Content-Type': 'application/json',
          'PayPal-Request-Id': requestId(expected.customId, 'capture'), Prefer: 'return=representation',
        },
        body: '{}',
      });
    } catch (error) {
      // If another request captured this order, read the authoritative record below.
      if (error.status !== 422 || error.detail !== 'ORDER_ALREADY_CAPTURED') throw error;
    }
    const verifiedOrder = await request(detailsPath, { headers });
    const verifiedUnit = verifyOrder(verifiedOrder, payment, expected, merchantId);
    if (method && !verifiedOrder.payment_source?.[method]) throw new PayPalError();
    if (fulfillment === 'shipping' && !matchesShipping(verifiedUnit.shipping?.address, country, postalCode)) {
      throw new PayPalError();
    }
    return settlementStatus(verifiedUnit, expected);
  }

  async function webhook(incoming) {
    const metadata = webhookHeaders(incoming.headers, environment);
    const { raw, event } = await readWebhookBody(incoming);
    if (!webhookEvents.has(event.event_type)) return null;
    const headers = await authenticate();
    // The signature covers the original JSON bytes, including whitespace and key order.
    const fields = JSON.stringify({ ...metadata, webhook_id: webhookId });
    const verification = await request('/v1/notifications/verify-webhook-signature', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: `${fields.slice(0, -1)},"webhook_event":${raw}}`,
    });
    if (verification.verification_status !== 'SUCCESS') throw new PayPalError(400);

    const reference = event.event_type === 'CHECKOUT.ORDER.APPROVED'
      ? event.resource?.id : event.resource?.supplementary_data?.related_ids?.order_id;
    if (typeof reference !== 'string' || !providerId.test(reference)) return null;
    const order = await request(`/v2/checkout/orders/${reference}?fields=payment_source`, { headers });
    const unit = order.purchase_units?.[0];
    const match = typeof unit?.custom_id === 'string'
      ? /^([a-f0-9]{24}):(deposit|balance):([a-f0-9-]{36})$/.exec(unit.custom_id) : null;
    if (order.id !== reference || order.intent !== 'CAPTURE' || order.purchase_units?.length !== 1 || !match ||
      unit.reference_id !== match[3] || (merchantId && unit.payee?.merchant_id !== merchantId)) return null;
    return { orderId: match[1], phase: match[2], attemptId: match[3], reference };
  }

  return {
    methods,
    ...(enableVenmo === true ? { venmoClient: { clientId, environment } } : {}),
    ...(typeof webhookId === 'string' && /^[A-Za-z0-9]{1,50}$/.test(webhookId) ? { webhook } : {}),
    create,
    settle,
  };
}
