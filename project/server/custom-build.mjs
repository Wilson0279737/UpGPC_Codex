import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import pricing from '../shared/custom-build-pricing.json' with { type: 'json' };
import { minimumPaymentFeeReserveCents, quoteContributionCents } from '../shared/quote-costs.mjs';
import terms from '../shared/custom-build-terms.json' with { type: 'json' };

const { buildFeeCents } = terms;
const { minimumMarkupPercent } = pricing;
const termsDigest = createHash('sha256').update(JSON.stringify(terms.sections)).digest('hex');
const photoByteLimit = 2 * 1024 * 1024;
const orderBodyLimit = 32 * 1024;
const updateBodyLimit = Math.ceil(photoByteLimit * 4 / 3) + 4096;
const guestAccessDuration = 90 * 24 * 60 * 60 * 1000;
const requestCategories = new Set(['cpu', 'gpu', 'motherboard', 'memory', 'storage', 'power', 'case', 'cooler']);
const quoteCategories = new Set([...requestCategories, 'software', 'accessories', 'other']);
const partConditions = new Set(['new', 'open-box', 'tested-used']);
const uuidPattern = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
const idPattern = /^[a-f\d]{24}$/;
const authPattern = /^Bearer ([^\s]{1,256})$/i;
const michiganDate = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'America/Detroit' });
const michiganOffset = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Detroit', timeZoneName: 'shortOffset' });
const pricingVersion = 2;
const maxPricingAge = 48 * 60 * 60 * 1000;
export const privateResponseHeaders = {
  'Cache-Control': 'private, no-store, max-age=0',
  'Netlify-CDN-Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; sandbox",
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Referrer-Policy': 'no-referrer',
  'Strict-Transport-Security': 'max-age=31536000',
  Vary: 'Authorization, Cookie, Origin, Sec-Fetch-Site',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
};

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function fail(message, status = 400) {
  throw new RequestError(status, message);
}

function json(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: { ...privateResponseHeaders, ...headers } });
}

function plainObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(`${label} must be an object.`);
  return value;
}

function readText(value, label, max, optional = false) {
  if (optional && (value === undefined || value === null)) return '';
  if (typeof value !== 'string' || value.length > max) fail(`${label} must be ${max} characters or fewer.`);
  const normalized = value.trim();
  if (!optional && !normalized) fail(`Enter ${label.toLowerCase()}.`);
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(normalized)) fail(`${label} contains an unsupported character.`);
  return normalized;
}

function readCents(value, label, minimum = 0) {
  if (!Number.isSafeInteger(value) || value < minimum) fail(`Enter a valid ${label.toLowerCase()}.`);
  return value;
}

function readDate(value, label) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) fail(`Enter a valid ${label}.`);
  const parsed = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(+parsed) || parsed.toISOString().slice(0, 10) !== value) fail(`Enter a valid ${label}.`);
  return value;
}

function today(now) {
  const parts = Object.fromEntries(michiganDate.formatToParts(now).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month.padStart(2, '0')}-${parts.day.padStart(2, '0')}`;
}

function nextDate(date) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + 1);
  return day;
}

function paymentDeadline(expiresOn) {
  const day = nextDate(expiresOn);
  // UTC midnight still falls on the previous evening in Michigan, before a possible DST shift.
  const offset = michiganOffset.formatToParts(day).find(part => part.type === 'timeZoneName').value;
  return new Date(day.getTime() - Number(offset.slice(3)) * 60 * 60 * 1000).toISOString();
}

function minimumPartPrice(cost) {
  const markup = Math.floor(cost / 100) * minimumMarkupPercent + Math.ceil((cost % 100) * minimumMarkupPercent / 100);
  return Math.max(1, cost + markup);
}

function hasCostEvidence(value) {
  return typeof value === 'string' && value.trim().length >= 3 && value.length <= 160 && !/[\x00-\x1f\x7f]/.test(value);
}

function costBudgetError(quote) {
  const { shippingCostCents, otherCostCents, paymentFeeReserveCents } = quote.costBudget ?? {};
  if (![shippingCostCents, otherCostCents, paymentFeeReserveCents].every(cents => Number.isSafeInteger(cents) && cents >= 0)) {
    return 'Enter the shipping, other order costs and payment fee reserve.';
  }
  if ((quote.shippingCents === 0) !== (shippingCostCents === 0) || shippingCostCents > quote.shippingCents) {
    return 'The shipping price must cover the actual shipping cost. Pickup has no shipping cost.';
  }
  if (!(paymentFeeReserveCents >= minimumPaymentFeeReserveCents(quote.depositCents, quote.totalCents))) {
    return 'The payment fee reserve must cover both installments.';
  }
  if (!(quoteContributionCents(quote) >= 0)) return 'The quote must cover all verified costs after tax and payment fees.';
  return undefined;
}

export function quoteHasVerifiedPricing(quote) {
  if (quote?.pricingVersion !== pricingVersion || !Number.isFinite(Date.parse(quote.costVerifiedOn)) ||
    !Number.isFinite(Date.parse(quote.payByAt)) || !Array.isArray(quote.parts) || !quote.parts.length ||
    ![quote.buildFeeCents, quote.shippingCents, quote.taxCents].every(cents => Number.isSafeInteger(cents) && cents >= 0) ||
    !quote.parts.every(part => Number.isSafeInteger(part?.landedCostCents) && part.landedCostCents > 0 &&
      hasCostEvidence(part.costEvidence) && Number.isSafeInteger(part.priceCents) && part.priceCents >= minimumPartPrice(part.landedCostCents))) return false;
  const total = quote.parts.reduce((sum, part) => sum + part.priceCents, quote.buildFeeCents + quote.shippingCents + quote.taxCents);
  return Number.isSafeInteger(total) && total === quote.totalCents && Number.isSafeInteger(quote.depositCents) &&
    quote.depositCents > 0 && quote.depositCents < total && !costBudgetError(quote);
}

function hasAcceptedQuote(order) {
  return Boolean(order.quote && order.acceptedAt && order.acceptedQuoteVersion === order.quote.version);
}

export function quoteHasCurrentPricing(quote, now) {
  return quoteHasVerifiedPricing(quote) && Number.isFinite(+now) && +now < Date.parse(quote.payByAt);
}

function requireCostAttestation(verified) {
  if (verified !== true) {
    fail('Confirm the exact parts are available and secured at the entered landed costs through the quote expiration.', 422);
  }
}

function withLandedCost(part, costs, index) {
  const { landedCostCents: value, costEvidence } = plainObject(costs, `Cost for part ${index + 1}`);
  const landedCostCents = readCents(value, `Landed cost for part ${index + 1}`, 1);
  if (!hasCostEvidence(costEvidence)) {
    fail(`Enter an invoice, reservation or stock reference for part ${index + 1} using 3 to 160 characters.`, 422);
  }
  if (part.priceCents < minimumPartPrice(landedCostCents)) {
    fail(`Selling price for part ${index + 1} must be at least ${minimumMarkupPercent}% above its landed cost.`, 422);
  }
  return { ...part, landedCostCents, costEvidence: costEvidence.trim() };
}

function requireRequestedCategories(parts, request) {
  const quoted = new Set(parts.map(part => part.category));
  if (request.parts.some(part => !quoted.has(part.category))) fail('Quote a part for every category in the customer’s build request.', 422);
}

function requireCostBudget(quote, value) {
  const budget = plainObject(value, 'Cost budget');
  const costBudget = {
    shippingCostCents: budget.shippingCostCents, otherCostCents: budget.otherCostCents,
    paymentFeeReserveCents: budget.paymentFeeReserveCents,
  };
  const error = costBudgetError({ ...quote, costBudget });
  if (error) fail(error, 422);
  return costBudget;
}

export function isSameOriginRequest(request, { requireProof = false } = {}) {
  const target = new URL(request.url).origin;
  const origin = request.headers.get('origin');
  const fetchSite = request.headers.get('sec-fetch-site');
  if ((origin && origin !== target) || (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none')) return false;
  if (!requireProof || origin === target || fetchSite === 'same-origin') return true;
  const referer = request.headers.get('referer');
  return URL.canParse(referer) && new URL(referer).origin === target;
}

async function readBody(request, limit) {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    fail('Send a JSON request.', 415);
  }
  if (!request.body || Number(request.headers.get('content-length')) > limit) fail('This request is too large or empty.', 413);
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      fail('This request is too large.', 413);
    }
    chunks.push(value);
  }
  try {
    return plainObject(JSON.parse(Buffer.concat(chunks, size).toString('utf8')), 'Request');
  } catch (error) {
    if (error instanceof RequestError) throw error;
    fail('This request is not valid JSON.');
  }
}

function readRequest(body) {
  const name = readText(body.name, 'Name', 120);
  const email = readText(body.email, 'Email address', 254);
  // Match the browser's address shape, with a routable domain and normalized dot groups.
  const [mailbox, domain, extra] = email.split('@');
  if (
    extra !== undefined || !mailbox || mailbox.length > 64 ||
    !/^[\p{L}\p{N}!#$%&'*+\-/=?^_`{|}~]+(?:\.[\p{L}\p{N}!#$%&'*+\-/=?^_`{|}~]+)*$/u.test(mailbox) ||
    !domain || !domain.includes('.') || !domain.split('.').every(label => /^[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?$/u.test(label))
  ) fail('Enter a valid email address.');
  if (body.fulfillment !== 'pickup' && body.fulfillment !== 'shipping') fail('Choose pickup or shipping.');
  const shipping = body.fulfillment === 'shipping';
  const country = shipping ? readText(body.country, 'Country', 2).toUpperCase() : 'US';
  const postalCode = shipping ? readText(body.postalCode, 'Postal code', 20, country !== 'US') : '';
  if (!/^[A-Z]{2}$/.test(country) || country === 'ZZ') fail('Choose a destination country.');
  if (shipping && country === 'US' && !/^\d{5}(-\d{4})?$/.test(postalCode)) fail('Enter a US ZIP code.');
  if (typeof body.allowTestedParts !== 'boolean') fail('Choose your preference for tested parts.');
  if (!Array.isArray(body.parts) || body.parts.length > requestCategories.size) fail('Enter up to eight requested parts.');
  const usedCategories = new Set();
  const parts = body.parts.map((entry) => {
    const part = plainObject(entry, 'Part');
    if (!requestCategories.has(part.category) || usedCategories.has(part.category)) fail('Choose one part per category.');
    usedCategories.add(part.category);
    const limit = typeof part.model === 'string' && /^https?:\/\//i.test(part.model) ? 1800 : 160;
    const model = readText(part.model, 'Part model or link', limit);
    if (part.specialOrder !== undefined && typeof part.specialOrder !== 'boolean') fail('The part request is invalid.');
    return { category: part.category, model, specialOrder: part.specialOrder === true };
  });
  return { name, email, fulfillment: body.fulfillment, country, postalCode, allowTestedParts: body.allowTestedParts, parts,
    notes: readText(body.notes, 'Notes', 2000, true) };
}

function readQuote(value, request, now) {
  const draft = plainObject(value, 'Quote');
  const currentDate = today(now);
  requireCostAttestation(draft.costsVerified);
  if (!Array.isArray(draft.parts) || !draft.parts.length || draft.parts.length > 16) fail('Enter the exact parts in the quote.');
  const parts = draft.parts.map((entry, index) => {
    const part = plainObject(entry, 'Quoted part');
    if (!quoteCategories.has(part.category)) fail('Select the category of each quoted part.');
    if (!partConditions.has(part.condition)) fail('Choose a condition for each quoted part.');
    if (part.condition !== 'new' && !request.allowTestedParts) fail('This customer requested new parts.');
    const publicPart = { category: part.category, model: readText(part.model, 'Quoted part model', 160), condition: part.condition,
      priceCents: readCents(part.priceCents, 'Part price', 1) };
    return withLandedCost(publicPart, part, index);
  });
  requireRequestedCategories(parts, request);
  const shippingCents = readCents(draft.shippingCents, 'Shipping price', request.fulfillment === 'shipping' ? 1 : 0);
  if (request.fulfillment === 'pickup' && shippingCents !== 0) fail('Pickup orders have no shipping charge.');
  const taxCents = readCents(draft.taxCents, 'Tax amount');
  const totalCents = parts.reduce((total, part) => total + part.priceCents, buildFeeCents + shippingCents + taxCents);
  if (!Number.isSafeInteger(totalCents)) fail('Enter a valid quote total.');
  const depositCents = readCents(draft.depositCents, 'Deposit amount', 1);
  if (depositCents >= totalCents) fail('The deposit must leave a balance due.');
  const expiresOn = readDate(draft.expiresOn, 'quote expiration date');
  const readyBy = readDate(draft.readyBy, 'fulfillment date');
  if (expiresOn < currentDate || readyBy < expiresOn) fail('Use a current expiration date and a fulfillment date on or after it.');
  if (expiresOn > nextDate(currentDate).toISOString().slice(0, 10)) {
    fail('Set quote expiration for today or tomorrow in Michigan, while your parts and prices are secured.', 422);
  }
  const payByAt = new Date(Math.min(Date.parse(paymentDeadline(expiresOn)), now.getTime() + maxPricingAge)).toISOString();
  const costBudget = requireCostBudget({ totalCents, taxCents, depositCents, shippingCents, parts }, draft.costBudget);
  return { version: randomUUID(), parts, buildFeeCents, shippingCents, taxCents, depositCents, totalCents,
    expiresOn, payByAt, readyBy, notes: readText(draft.notes, 'Quote notes', 2000, true),
    costBudget, pricingVersion, costVerifiedOn: currentDate };
}

function allowedHostedLink(value, allowedHosts) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password && !parsed.port &&
      allowedHosts.has(parsed.hostname) ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}

const readList = (input) => (Array.isArray(input) ? input : input.split(',')).map(value => value.trim()).filter(Boolean);
const ipospaysHost = 'pay.ipospays.com';
const buildPaymentHosts = (input) => new Set([ipospaysHost, 'pay.stripe.com', ...readList(input).map(host => host.toLowerCase())]);

export function isManagedStaff(customer, staffIds = []) {
  return Boolean(customer && readList(staffIds).includes(customer.id));
}

function approvedShippingCountries(input) {
  const selected = readList(input).map(code => code.toUpperCase());
  const names = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
  const valid = selected.every(code => /^[A-Z]{2}$/.test(code) && code !== 'ZZ' && names.of(code));
  return new Set(valid ? ['US', ...selected] : ['US']);
}

function allowQuoteDestination(request, countries) {
  if (request.fulfillment === 'shipping' && !countries.has(request.country)) {
    fail('Review the destination’s shipping, duties, and customer terms before enabling quotes for that country.', 422);
  }
}

function hostedLink(value, allowedHosts) {
  if (!allowedHosts.size) fail('Set the shop’s approved payment provider host before adding links.', 503);
  const entered = readText(value, 'Payment link', 2000);
  const result = allowedHostedLink(entered, allowedHosts);
  if (!result) fail('Use a secure link from the shop’s approved payment provider.');
  return result;
}

function ipospaysUrl(value) {
  if (!URL.canParse(value)) return null;
  const url = new URL(value);
  return url.hostname === ipospaysHost ? url : null;
}

function samePaymentLink(first, second) {
  if (!first || !second) return false;
  if (first === second) return true;
  const original = ipospaysUrl(first);
  const next = ipospaysUrl(second);
  const token = original?.searchParams.get('t');
  return Boolean(original && next && (token ? token === next.searchParams.get('t') :
    original.pathname === next.pathname && original.search === next.search));
}

function requireSeparateBalanceLink(order, link) {
  if (samePaymentLink(order.depositLink, link)) fail('Use a separate payment link for the remaining balance.', 409);
}

function recordCardPayment(order, phase, body, now) {
  if (!ipospaysUrl(order[phase === 'deposit' ? 'depositLink' : 'balanceLink'])) return;
  const { depositCents, totalCents } = order.quote;
  const amountCents = readCents(body.amountCents, 'amount collected', 1);
  if (amountCents !== (phase === 'deposit' ? depositCents : totalCents - depositCents)) {
    fail('The amount collected in iPOSpays must match this phase of the accepted quote.', 422);
  }
  const processorReference = readText(body.processorReference, 'Processor transaction ID', 100);
  if (!/^[A-Za-z\d][A-Za-z\d._-]*$/.test(processorReference)) fail('Enter a valid iPOSpays transaction ID.');
  const otherPhase = phase === 'deposit' ? 'balance' : 'deposit';
  if (order.staffCardPayments?.[otherPhase]?.processorReference.toUpperCase() === processorReference.toUpperCase()) {
    fail('That iPOSpays transaction was already recorded for this order.', 409);
  }
  let paidAt;
  if (phase === 'deposit') {
    const timestamp = typeof body.processorPaidAt === 'string' ? Date.parse(body.processorPaidAt) : NaN;
    if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString() !== body.processorPaidAt ||
      !(timestamp >= Date.parse(order.acceptedAt) && timestamp < Date.parse(order.quote.payByAt) && timestamp <= now.getTime())) {
      fail('Enter the iPOSpays payment time within the accepted quote’s payment window. Reconcile late or early funds in CloudPOS.', 422);
    }
    paidAt = body.processorPaidAt;
  }
  order.staffCardPayments = { ...order.staffCardPayments, [phase]: { amountCents, processorReference } };
  return paidAt;
}

function requireDepositDeadline(expiresOnTime) {
  if (expiresOnTime !== true) fail('Confirm that the provider will expire the payment link by the quote deadline.', 422);
}

function readPhoto(body) {
  const name = readText(body.name, 'Photo name', 120);
  if (typeof body.data !== 'string') fail('Choose a JPG, PNG, or WebP photo.');
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z\d+/]+={0,2})$/.exec(body.data);
  if (!match || match[2].length % 4 !== 0) fail('Choose a JPG, PNG, or WebP photo.');
  const [, type, encoded] = match;
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.length > photoByteLimit) fail('Choose a photo no larger than 2 MB.', 413);
  const matchesType = {
    'image/jpeg': bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255])),
    'image/png': bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    'image/webp': bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP',
  };
  if (!matchesType[type]) fail('The photo file does not match its stated format.');
  return { name, type, bytes, digest: createHash('sha256').update(bytes).digest('hex') };
}

function requireStatus(order, ...allowed) {
  if (!allowed.includes(order.status)) fail('This action is unavailable for the current order status. Refresh the order.', 409);
}

function orderSummary(order) {
  const { id, createdAt, updatedAt, status, request: { name, email, fulfillment } } = order;
  return { id, createdAt, updatedAt, status, name, email, fulfillment };
}

function sameSecret(a, b) {
  const digest = value => createHash('sha256').update(value).digest();
  return Boolean(a && b && timingSafeEqual(digest(a), digest(b)));
}

function guestLinkExpiry(order) {
  return Date.parse(order.guestLinkIssuedAt ?? order.createdAt) + guestAccessDuration;
}

function guestAccessToken(order, secret) {
  const grant = order.guestLinkVersion ? `customer:${order.id}:${order.guestLinkVersion}` : `customer:${order.id}`;
  return createHmac('sha256', secret).update(grant).digest('base64url');
}

export function verifyGuestOrderAccess(order, token, secret, now = new Date()) {
  return Boolean(order && !order.customerAccountId && typeof secret === 'string' && secret.trim().length >= 24 &&
    typeof token === 'string' && /^[a-zA-Z0-9_-]{43}$/.test(token) &&
    now.getTime() < guestLinkExpiry(order) && sameSecret(token, guestAccessToken(order, secret.trim())));
}

function serializeOrder(order, admin, hosts, now = new Date()) {
  const {
    id, createdAt, updatedAt, status, acceptedAt, acceptedQuoteVersion, acceptedTerms, termsVersion,
    depositPaidAt, balancePaidAt, testSummary, tracking, pickupDetails, closedReason,
  } = order;
  const { name, email, fulfillment, country, postalCode, allowTestedParts, parts, notes } = order.request;
  const request = { name, email, fulfillment, country, postalCode, allowTestedParts, parts, notes };
  const pricingVerified = quoteHasVerifiedPricing(order.quote);
  const acceptedPricing = pricingVerified && hasAcceptedQuote(order);
  let quote;
  if (order.quote) {
    const { version, parts, buildFeeCents, shippingCents, taxCents, depositCents, totalCents, expiresOn, payByAt, readyBy, notes,
      termsVersion, termsSections, costVerifiedOn, costBudget } = order.quote;
    const visibleParts = admin ? parts : parts.map(({ category, model, condition, priceCents }) => ({ category, model, condition, priceCents }));
    quote = { version, parts: visibleParts, buildFeeCents, shippingCents, taxCents, depositCents, totalCents, expiresOn, payByAt, readyBy,
      notes, termsVersion, termsSections, ...(admin ? { costVerifiedOn, costBudget } : {}) };
  }
  const photosAreVisible = admin || ['ready', 'paid', 'completed'].includes(status);
  const expires = guestLinkExpiry(order);
  const staffCheckout = admin && order.checkoutAttempts && Object.fromEntries(
    ['deposit', 'balance'].flatMap(phase => {
      const attempt = order.checkoutAttempts[phase];
      if (!attempt) return [];
      const { method, reference, state } = attempt;
      return [[phase, { method, reference, state }]];
    }),
  );
  return {
    id, createdAt, updatedAt, status, request, quote, pricingVerified, acceptedAt, acceptedQuoteVersion, acceptedTerms, termsVersion,
    depositPaidAt, balancePaidAt, testSummary, tracking, pickupDetails, closedReason,
    photos: photosAreVisible ? order.photos.map(({ id, name }) => ({ id, name })) : [],
    ...(admin || (status === 'accepted' && acceptedPricing && quoteHasCurrentPricing(order.quote, now)) ? { depositLink: allowedHostedLink(order.depositLink, hosts) } : {}),
    ...(admin || (status === 'ready' && acceptedPricing) ? { balanceLink: allowedHostedLink(order.balanceLink, hosts) } : {}),
    ...(depositPaidAt ? { depositReceiptLink: allowedHostedLink(order.depositReceiptLink, hosts) } : {}),
    ...(balancePaidAt ? { balanceReceiptLink: allowedHostedLink(order.balanceReceiptLink, hosts) } : {}),
    ...(admin ? { accountLinked: Boolean(order.customerAccountId) } : {}),
    ...(staffCheckout ? { staffCheckout } : {}),
    ...(admin && order.staffCardPayments ? { staffCardPayments: order.staffCardPayments } : {}),
    ...(admin && !order.customerAccountId && Number.isFinite(expires) ? { guestLinkExpiresAt: new Date(expires).toISOString() } : {}),
  };
}

export function serializeCustomerOrder(order, paymentHosts = []) {
  return serializeOrder(order, false, buildPaymentHosts(paymentHosts));
}

function hasOpenCheckout(order, phase) {
  return ['starting', 'open'].includes(order.checkoutAttempts?.[phase]?.state);
}

export function createBuildHandler({
  store, adminKey = '', accessSecret = '', paymentHosts = [], staffIds = [], shippingCountries = [], allowLocalAdmin = true,
  managedCheckout = false, getVerifiedCustomer = async () => null, checkIntakeAvailability = () => allowLocalAdmin,
  clock = () => new Date(),
}) {
  const key = adminKey.trim();
  const secret = accessSecret.trim() || (allowLocalAdmin && key.length >= 24
    ? createHmac('sha256', key).update('upgpc-order-access-v1').digest('hex') : '');
  const hosts = buildPaymentHosts(paymentHosts);
  const staff = readList(staffIds);
  const destinations = approvedShippingCountries(shippingCountries);
  const staffConfigured = staff.length > 0 || (allowLocalAdmin && key.length >= 24);
  const canAccessOrders = Boolean(store && secret.length >= 24 && (!allowLocalAdmin || staffConfigured));
  const offersManagedCheckout = order => managedCheckout && order.request.fulfillment === 'pickup';
  const visibleOrder = (order, admin) => ({ ...serializeOrder(order, admin, hosts, clock()), managedCheckout: offersManagedCheckout(order) });

  async function acceptsRequests() {
    if (!canAccessOrders || !staffConfigured) return false;
    try {
      return await checkIntakeAvailability() === true;
    } catch {
      return false;
    }
  }

  async function submit(request, customer) {
    const body = await readBody(request, orderBodyLimit);
    if (typeof body.requestId !== 'string' || !uuidPattern.test(body.requestId)) fail('The request could not be identified. Reload and try again.');
    const input = readRequest(body);
    const ownerId = customer && customer.email.trim().toLowerCase() === input.email.toLowerCase() ? customer.id : undefined;
    const requestId = body.requestId.toLowerCase();
    const requestKey = ownerId ? `submission:account:${JSON.stringify([ownerId, requestId])}` : `submission:${requestId}`;
    const id = createHmac('sha256', secret).update(requestKey).digest('hex').slice(0, 24);
    const now = clock();
    const timestamp = now.toISOString();
    const order = {
      id, status: 'requested', request: input, photos: [], createdAt: timestamp, updatedAt: timestamp,
      ...(ownerId ? { customerAccountId: ownerId } : {}),
    };
    if (!await store.putOrder(order)) {
      const existing = (await store.getOrder(id))?.order;
      if (!existing || JSON.stringify(existing.request) !== JSON.stringify(input) || existing.guestLinkVersion ||
        now.getTime() >= guestLinkExpiry(existing) || (existing.customerAccountId && existing.customerAccountId !== ownerId)) {
        fail('This request identifier has already been used. Refresh and submit again.', 409);
      }
      return json({ orderId: id, ...(ownerId ? { linkedToAccount: true } : { accessToken: guestAccessToken(existing, secret), linkedToAccount: false }) });
    }
    return json({ orderId: id, ...(ownerId ? { linkedToAccount: true } : { accessToken: guestAccessToken(order, secret), linkedToAccount: false }) }, 201);
  }

  async function update(order, etag, request, admin, customer) {
    const body = await readBody(request, admin ? updateBodyLimit : orderBodyLimit);
    const now = clock();
    let photoKey;
    if (body.action === 'accept') {
      const belongsToCustomer = Boolean(customer && order.customerAccountId === customer.id);
      if ((admin || order.customerAccountId) && !belongsToCustomer) {
        fail('Only the customer may accept this quote. Use the account that saved the order.', 403);
      }
      if (body.termsAccepted !== true || body.termsVersion !== terms.version || body.quoteVersion !== order.quote?.version) {
        fail('Review and accept the current quote and order terms.', 409);
      }
      if (order.acceptedQuoteVersion === body.quoteVersion && order.termsVersion === terms.version) {
        if (order.status === 'accepted' && !quoteHasCurrentPricing(order.quote, now)) {
          fail('The shop needs to verify the current parts and prices before taking payment.', 409);
        }
        return json({ order: visibleOrder(order, admin) });
      }
      requireStatus(order, 'quoted');
      if (order.quote.expiresOn < today(now)) fail('This quote expired. Contact the shop for an updated quote.', 409);
      if (!quoteHasCurrentPricing(order.quote, now)) fail('The shop needs to verify the current parts and prices before you can accept this quote.', 409);
      allowQuoteDestination(order.request, destinations);
      if (order.quote.termsVersion !== terms.version || order.quote.termsDigest !== termsDigest) {
        fail('The order terms have changed. Contact the shop for an updated quote.', 409);
      }
      order.status = 'accepted';
      order.acceptedAt = now.toISOString();
      order.acceptedQuoteVersion = order.quote.version;
      order.termsVersion = terms.version;
      order.acceptedTerms = order.quote.termsSections;
    } else {
      if (!admin) fail('This action is reserved for the shop.', 403);
      switch (body.action) {
        case 'quote':
          requireStatus(order, 'requested', 'quoted', 'accepted');
          if (hasOpenCheckout(order, 'deposit')) fail('Verify or expire the online deposit checkout before replacing the quote.', 409);
          if (order.depositLink && body.previousDepositLinkVoided !== true) {
            fail('Verify the previous deposit link is retired and unpaid in the provider dashboard before replacing this quote.', 409);
          }
          allowQuoteDestination(order.request, destinations);
          order.quote = {
            ...readQuote(body.quote, order.request, now),
            termsVersion: terms.version, termsSections: terms.sections, termsDigest,
          };
          if (order.request.fulfillment === 'shipping' && order.request.country !== 'US' && !order.quote.notes) {
            fail('Add a quote note covering duties, taxes, and shipment coverage for this destination.');
          }
          if (body.depositLink) {
            requireDepositDeadline(body.depositLinkExpiresOnTime);
            const link = hostedLink(body.depositLink, hosts);
            if (ipospaysUrl(link)) fail('Wait for the customer to accept the quote before adding an iPOSpays deposit link.', 409);
            if (samePaymentLink(link, order.depositLink)) fail('Create a new provider link for the revised quote.', 409);
            order.depositLink = link;
          } else {
            delete order.depositLink;
          }
          delete order.acceptedAt;
          delete order.acceptedQuoteVersion;
          delete order.acceptedTerms;
          delete order.termsVersion;
          order.status = 'quoted';
          break;
        case 'depositLink': {
          requireStatus(order, 'quoted', 'accepted');
          if (!quoteHasCurrentPricing(order.quote, now)) fail('Publish a new quote with confirmed prices before sharing a deposit link.', 409);
          if (hasOpenCheckout(order, 'deposit')) fail('An online deposit is in progress. Verify it before replacing the payment link.', 409);
          const link = hostedLink(body.url, hosts);
          if (ipospaysUrl(link) && (order.status !== 'accepted' || !hasAcceptedQuote(order))) {
            fail('Wait for the customer to accept the quote before adding an iPOSpays deposit link.', 409);
          }
          if (link === order.depositLink && body.previousDepositLinkVoided !== true) return json({ order: visibleOrder(order, admin) });
          if (order.depositLink && body.previousDepositLinkVoided !== true) {
            fail('Verify the previous deposit link is retired and unpaid in the provider dashboard before replacing it.', 409);
          }
          if (samePaymentLink(link, order.depositLink)) fail('Create a new provider link for the quote.', 409);
          requireDepositDeadline(body.depositLinkExpiresOnTime);
          order.depositLink = link;
          break;
        }
        case 'verifyQuoteCosts': {
          requireStatus(order, 'deposit_paid', 'ready');
          if (!order.depositPaidAt || !hasAcceptedQuote(order) ||
            quoteHasVerifiedPricing(order.quote) || hasOpenCheckout(order, 'balance')) {
            fail('This order is unavailable for cost verification. Check its quote and active payments.', 409);
          }
          requireCostAttestation(body.costsVerified);
          if (!Array.isArray(body.partCosts) || body.partCosts.length !== order.quote.parts.length) {
            fail('Enter the landed cost for each already accepted part.');
          }
          const parts = order.quote.parts.map((part, index) => withLandedCost(part, body.partCosts[index], index));
          requireRequestedCategories(parts, order.request);
          const costBudget = requireCostBudget({ ...order.quote, parts }, body.costBudget);
          const expiresOn = readDate(order.quote.expiresOn, 'quote expiration date');
          const verified = { ...order.quote, parts, costBudget, pricingVersion, costVerifiedOn: today(now),
            payByAt: order.quote.payByAt ?? paymentDeadline(expiresOn) };
          if (!quoteHasVerifiedPricing(verified)) fail('The accepted quote total could not be verified.', 409);
          order.quote = verified;
          break;
        }
        case 'renewGuestLink':
          if (order.customerAccountId) fail('This order uses account access.', 409);
          order.guestLinkVersion = randomUUID();
          order.guestLinkIssuedAt = now.toISOString();
          break;
        case 'confirmDeposit': {
          requireStatus(order, 'accepted');
          if (!hasAcceptedQuote(order) || !quoteHasVerifiedPricing(order.quote)) fail('Verify the quote and reconcile any payment with the processor before starting this build.', 409);
          if (hasOpenCheckout(order, 'deposit')) fail('An online deposit is in progress. Verify it through checkout.', 409);
          if (!order.depositLink) fail('Add the hosted deposit payment link first.', 409);
          const paidAt = recordCardPayment(order, 'deposit', body, now) ?? now.toISOString();
          order.status = 'deposit_paid';
          order.depositPaidAt = paidAt;
          if (body.receiptUrl) order.depositReceiptLink = hostedLink(body.receiptUrl, hosts);
          break;
        }
        case 'uploadPhoto': {
          requireStatus(order, 'deposit_paid');
          const photo = readPhoto(body);
          if (order.photos.some(entry => entry.digest === photo.digest)) return json({ order: visibleOrder(order, admin) });
          if (order.photos.length >= 6) fail('An order can contain up to six photos.');
          const id = randomUUID();
          photoKey = id;
          await store.putPhoto(order.id, id, photo.bytes);
          order.photos.push({ id, name: photo.name, type: photo.type, digest: photo.digest });
          break;
        }
        case 'ready':
          requireStatus(order, 'deposit_paid');
          if (!hasAcceptedQuote(order) || !quoteHasVerifiedPricing(order.quote)) fail('Verify the accepted parts and landed costs before opening balance payment.', 409);
          if (!order.photos.length) fail('Upload a photo before marking the build ready.', 409);
          order.testSummary = readText(body.testSummary, 'Test summary', 2000);
          if (body.balanceLink) {
            const link = hostedLink(body.balanceLink, hosts);
            requireSeparateBalanceLink(order, link);
            order.balanceLink = link;
          }
          if (order.request.fulfillment === 'pickup' && body.pickupDetails) {
            order.pickupDetails = readText(body.pickupDetails, 'Pickup instructions', 500);
          }
          order.status = 'ready';
          break;
        case 'balanceLink': {
          requireStatus(order, 'ready');
          if (!hasAcceptedQuote(order) || !quoteHasVerifiedPricing(order.quote)) fail('Verify the accepted parts and landed costs before opening balance payment.', 409);
          if (hasOpenCheckout(order, 'balance')) fail('An online balance payment is in progress. Verify it before replacing the payment link.', 409);
          const link = hostedLink(body.url, hosts);
          requireSeparateBalanceLink(order, link);
          if (link === order.balanceLink && body.previousBalanceLinkVoided !== true) return json({ order: visibleOrder(order, admin) });
          if (samePaymentLink(order.balanceLink, link)) fail('Create a new provider link for the balance.', 409);
          if (order.balanceLink && body.previousBalanceLinkVoided !== true) {
            fail('Verify the previous balance link is retired and unpaid in the provider dashboard before replacing it.', 409);
          }
          order.balanceLink = link;
          break;
        }
        case 'confirmBalance':
          requireStatus(order, 'ready');
          if (!hasAcceptedQuote(order) || !quoteHasVerifiedPricing(order.quote)) fail('Verify the accepted parts and landed costs before confirming the balance.', 409);
          if (hasOpenCheckout(order, 'balance')) fail('An online balance payment is in progress. Verify it through checkout.', 409);
          if (order.request.fulfillment === 'shipping' && !order.balanceLink) fail('Add the hosted balance payment link first.', 409);
          requireSeparateBalanceLink(order, order.balanceLink);
          recordCardPayment(order, 'balance', body, now);
          order.status = 'paid';
          order.balancePaidAt = now.toISOString();
          if (body.receiptUrl) order.balanceReceiptLink = hostedLink(body.receiptUrl, hosts);
          break;
        case 'complete':
          requireStatus(order, 'paid');
          if (order.request.fulfillment === 'shipping') order.tracking = readText(body.tracking, 'Carrier and tracking number', 250);
          else order.pickupDetails = readText(body.pickupDetails || order.pickupDetails, 'Pickup confirmation', 500);
          order.status = 'completed';
          break;
        case 'close':
          requireStatus(order, 'requested', 'quoted', 'accepted', 'deposit_paid', 'ready', 'paid');
          if (hasOpenCheckout(order, 'deposit') || hasOpenCheckout(order, 'balance')) fail('Verify or expire the open checkout before closing the order.', 409);
          order.closedReason = readText(body.reason, 'Reason for closing the order', 500);
          order.status = 'closed';
          break;
        default:
          fail('Choose an available order action.');
      }
      if (customer) order.updatedByStaff = customer.id;
    }
    order.updatedAt = now.toISOString();
    if (!await store.putOrder(order, etag)) {
      if (photoKey) await store.deletePhoto(order.id, photoKey);
      fail('The order was updated elsewhere. Refresh it and try again.', 409);
    }
    const accessToken = body.action === 'renewGuestLink' ? guestAccessToken(order, secret) : undefined;
    return json({ order: visibleOrder(order, admin), accessToken });
  }

  return async (request) => {
    try {
      if (!['GET', 'POST', 'PATCH'].includes(request.method)) {
        return json({ error: 'This request method is unavailable.' }, 405, { Allow: 'GET, POST, PATCH' });
      }
      if (!isSameOriginRequest(request)) fail('Submit this request from the store website.', 403);
      const { searchParams } = new URL(request.url);
      if (request.method === 'GET' && searchParams.get('availability') === '1') {
        return json({ acceptsRequests: await acceptsRequests() });
      }
      if (!canAccessOrders || (request.method === 'POST' && !await acceptsRequests())) {
        fail('Online build requests are temporarily unavailable. Please contact the shop.', 503);
      }
      const customer = await getVerifiedCustomer(request);
      if (customer && request.method !== 'GET' && !isSameOriginRequest(request, { requireProof: true })) {
        fail('Submit this request from the store website.', 403);
      }
      if (request.method === 'POST') return await submit(request, customer);
      const id = searchParams.get('id');
      const token = authPattern.exec(request.headers.get('authorization') ?? '')?.[1];
      const admin = isManagedStaff(customer, staff) || (allowLocalAdmin && key.length >= 24 && sameSecret(token, key));
      if (request.method === 'GET' && !id) {
        if (!admin) fail('Sign in with an authorized staff account.', 401);
        return json({ orders: (await store.listOrders()).map(orderSummary).sort((left, right) => right.createdAt.localeCompare(left.createdAt)) });
      }
      if (!id || !idPattern.test(id)) fail(admin ? 'The order ID is invalid.' : 'The order link is unavailable.', admin ? 400 : 401);
      if (!admin && !customer && (!token || !/^[a-zA-Z0-9_-]{43}$/.test(token))) fail('The order link is unavailable.', 401);
      const entry = await store.getOrder(id);
      if (!entry) fail(admin ? 'This order could not be found.' : 'The order link is unavailable.', admin ? 404 : 401);
      const { order, etag } = entry;
      const now = clock();
      const owner = customer && order.customerAccountId === customer.id;
      if (!admin && !owner && !verifyGuestOrderAccess(order, token, secret, now)) fail('The order link is unavailable.', 401);
      if (request.method === 'PATCH') return await update(order, etag, request, admin, customer);
      const photoId = searchParams.get('photo');
      if (photoId) {
        const photo = order.photos.find(item => item.id === photoId);
        if (!photo || (!admin && !['ready', 'paid', 'completed'].includes(order.status))) fail('This photo is unavailable.', 404);
        const bytes = await store.getPhoto(id, photo.id);
        if (!bytes) fail('This photo is unavailable.', 404);
        return new Response(bytes, { headers: { ...privateResponseHeaders, 'Content-Type': photo.type } });
      }
      const accessToken = admin && !order.customerAccountId && now.getTime() < guestLinkExpiry(order) ? guestAccessToken(order, secret) : undefined;
      return json({ order: visibleOrder(order, admin), accessToken });
    } catch (error) {
      if (error instanceof RequestError) return json({ error: error.message }, error.status);
      console.error('Custom build request failed:', error?.name);
      return json({ error: 'The order service could not complete this request. Please try again.' }, 500);
    }
  };
}

export function createMemoryBuildStore() {
  const orders = new Map();
  const photos = new Map();
  return {
    async getOrder(id) { return structuredClone(orders.get(id) ?? null); },
    async putOrder(order, etag) {
      const prior = orders.get(order.id);
      if (prior ? prior.etag !== etag : etag !== undefined) return false;
      orders.set(order.id, { order: structuredClone(order), etag: randomUUID() });
      return true;
    },
    async listOrders() { return [...orders.values()].map(entry => structuredClone(entry.order)); },
    async listCustomerOrders(customerId) {
      return [...orders.values()].filter(entry => entry.order.customerAccountId === customerId).map(entry => structuredClone(entry.order));
    },
    async putPhoto(id, photo, bytes) { photos.set(`${id}/${photo}`, new Uint8Array(bytes)); },
    async getPhoto(id, photo) { return photos.get(`${id}/${photo}`) ?? null; },
    async deletePhoto(id, photo) { photos.delete(`${id}/${photo}`); },
  };
}
