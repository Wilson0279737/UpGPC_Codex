import type { CheckoutMethod } from './checkout';
import type { QuoteCostBudget } from '../../shared/quote-costs.mjs';

export type BuildStatus = 'requested' | 'quoted' | 'accepted' | 'deposit_paid' | 'ready' | 'paid' | 'completed' | 'closed';
export type Fulfillment = 'pickup' | 'shipping';
export type Condition = 'new' | 'open-box' | 'tested-used';
type QuotedPart = { category: string; model: string; condition: Condition; priceCents: number };
type PartCost = { landedCostCents: number; costEvidence: string };

export type BuildRequest = {
  name: string;
  email: string;
  fulfillment: Fulfillment;
  country: string;
  postalCode: string;
  allowTestedParts: boolean;
  parts: { category: string; model: string; specialOrder?: boolean }[];
  notes?: string;
};

export type QuoteDraft = {
  parts: (QuotedPart & PartCost)[];
  costsVerified: true;
  costBudget: QuoteCostBudget;
  shippingCents: number;
  taxCents: number;
  depositCents: number;
  expiresOn: string;
  readyBy: string;
  notes?: string;
};

export type BuildQuote = Omit<QuoteDraft, 'parts' | 'costsVerified' | 'costBudget'> & {
  version: string;
  parts: (QuotedPart & Partial<PartCost>)[];
  costBudget?: QuoteCostBudget;
  termsVersion?: string;
  termsSections?: TermsSection[];
  buildFeeCents: number;
  totalCents: number;
  costVerifiedOn?: string;
  payByAt?: string;
};
export type BuildPhoto = { id: string; name: string };
export type TermsSection = { title: string; text: string };
export type StaffCheckoutPayment = {
  method: CheckoutMethod;
  reference?: string;
  state: 'starting' | 'open' | 'paid' | 'retry';
};
type StaffCardPayment = { amountCents: number; processorReference: string };
type PaymentConfirmation = { receiptUrl?: string; amountCents?: number; processorReference?: string; processorPaidAt?: string };

export type BuildOrder = {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: BuildStatus;
  request: BuildRequest;
  quote?: BuildQuote;
  depositLink?: string;
  balanceLink?: string;
  acceptedAt?: string;
  depositPaidAt?: string;
  balancePaidAt?: string;
  depositReceiptLink?: string;
  balanceReceiptLink?: string;
  guestLinkExpiresAt?: string;
  accountLinked?: boolean;
  managedCheckout?: boolean;
  pricingVerified?: boolean;
  staffCheckout?: Partial<Record<'deposit' | 'balance', StaffCheckoutPayment>>;
  staffCardPayments?: Partial<Record<'deposit' | 'balance', StaffCardPayment>>;
  termsVersion?: string;
  acceptedTerms?: TermsSection[];
  testSummary?: string;
  photos?: BuildPhoto[];
  tracking?: string;
  pickupDetails?: string;
  closedReason?: string;
};

export type OrderSummary = Pick<BuildOrder, 'id' | 'createdAt' | 'updatedAt' | 'status'> &
  Pick<BuildRequest, 'name' | 'email' | 'fulfillment'>;

export type OrderAction =
  | { action: 'quote'; quote: QuoteDraft; depositLink?: string; depositLinkExpiresOnTime?: boolean; previousDepositLinkVoided?: boolean }
  | { action: 'accept'; termsAccepted: true; quoteVersion: string; termsVersion: string }
  | { action: 'depositLink'; url: string; depositLinkExpiresOnTime?: boolean; previousDepositLinkVoided?: boolean }
  | { action: 'verifyQuoteCosts'; partCosts: PartCost[]; costBudget: QuoteCostBudget; costsVerified: true }
  | ({ action: 'confirmDeposit' } & PaymentConfirmation)
  | { action: 'uploadPhoto'; name: string; data: string }
  | { action: 'ready'; testSummary: string; balanceLink?: string; pickupDetails?: string }
  | { action: 'balanceLink'; url: string; previousBalanceLinkVoided?: boolean }
  | ({ action: 'confirmBalance' } & PaymentConfirmation)
  | { action: 'renewGuestLink' }
  | { action: 'complete'; tracking?: string; pickupDetails?: string }
  | { action: 'close'; reason: string };

export const statusLabels: Record<BuildStatus, string> = {
  requested: 'Quote requested', quoted: 'Quote ready', accepted: 'Awaiting deposit',
  deposit_paid: 'Build in progress', ready: 'Build tested', paid: 'Paid in full',
  completed: 'Fulfilled', closed: 'Closed',
};

export const conditionLabels: Record<Condition, string> = {
  new: 'New', 'open-box': 'Open box', 'tested-used': 'Tested used',
};

export const additionalCategoryLabels: Record<string, string> = {
  software: 'Software', other: 'Other', accessories: 'Accessories',
};

const endpoint = '/api/custom-build';

export const privateOrderPath = (id: string, token: string) => `/custom-build/order#${id}.${token}`;

export function splitOrderLink(hash: string) {
  const match = /^#([a-f0-9]{24})\.([a-zA-Z0-9_-]{43})$/.exec(hash);
  return match ? { id: match[1], token: match[2] } : null;
}

const michiganDate = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'America/Detroit' });

export function quoteDateRange(now = new Date()) {
  const parts = Object.fromEntries(michiganDate.formatToParts(now).map(({ type, value }) => [type, value]));
  const today = [parts.year, parts.month, parts.day].join('-');
  const nextDay = new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10);
  return { today, nextDay };
}

export function formatQuoteDeadline(quote: Pick<BuildQuote, 'payByAt' | 'expiresOn'>) {
  const deadline = Date.parse(quote.payByAt ?? '');
  return Number.isFinite(deadline) ? new Intl.DateTimeFormat('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short', timeZone: 'America/Detroit',
  }).format(deadline) : formatDate(quote.expiresOn);
}

export function formatDate(date: string) {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(date));
}

async function buildFetch(path: string, token?: string, init?: RequestInit) {
  const response = await fetch(`${endpoint}${path}`, {
    ...init,
    headers: { ...init?.headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    credentials: 'same-origin',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.error || 'The order service is temporarily unavailable. Please try again.');
  }
  return response;
}

export async function getOrders(token?: string): Promise<{ orders: OrderSummary[] }> {
  return (await buildFetch('', token)).json();
}

export async function getOrder(id: string, token?: string, signal?: AbortSignal): Promise<{ order: BuildOrder; accessToken?: string }> {
  return (await buildFetch(`?id=${encodeURIComponent(id)}`, token, { signal })).json();
}

export async function updateOrder(id: string, token: string | undefined, action: OrderAction): Promise<{ order: BuildOrder; accessToken?: string }> {
  return (await buildFetch(`?id=${encodeURIComponent(id)}`, token, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action),
  })).json();
}

export async function getPhoto(orderId: string, photoId: string, token: string | undefined, signal: AbortSignal) {
  const query = new URLSearchParams({ id: orderId, photo: photoId });
  return (await buildFetch(`?${query}`, token, { signal })).blob();
}
