import { splitOrderLink } from './api';

export type CheckoutMethod = 'card-wallet' | 'cash-app' | 'paypal' | 'venmo';
export type CheckoutStatus = 'paid' | 'pending' | 'retry' | 'unavailable';
export type CheckoutAttempt = { id: string; method: CheckoutMethod; url?: string; reference?: string; presentation?: 'venmo-sdk'; canCancel?: boolean };
export type CheckoutInfo = {
  phase: 'deposit' | 'balance' | null;
  amountCents?: number;
  methods: { id: CheckoutMethod; venmoClient?: { clientId: string; environment: 'sandbox' | 'live' } }[];
  attempt?: CheckoutAttempt | null;
  pricingExpired?: boolean;
  payByAt?: string;
  test?: boolean;
};

export function checkoutAccess(hash: string, search: string) {
  const guest = splitOrderLink(hash);
  if (guest) return guest;
  const id = new URLSearchParams(search).get('id');
  return id && /^[a-f0-9]{24}$/.test(id) ? { id, token: undefined } : null;
}

export function checkoutPath(id: string, token?: string) {
  return token ? `/custom-build/checkout#${id}.${token}` : `/custom-build/checkout?id=${id}`;
}

type Access = NonNullable<ReturnType<typeof checkoutAccess>>;
type Action = { action: 'start'; method: CheckoutMethod } | { action: 'verify' | 'close'; attemptId: string; reference?: string } | { action: 'return'; state: string };

export async function checkoutRequest<T>(access?: Access, action?: Action, signal?: AbortSignal): Promise<T> {
  const query = access ? `?id=${access.id}` : '';
  const response = await fetch(`/api/build-checkout${query}`, {
    method: action ? 'POST' : 'GET', signal, cache: 'no-store', credentials: 'same-origin', referrerPolicy: 'no-referrer',
    headers: { ...(access?.token ? { Authorization: `Bearer ${access.token}` } : {}), ...(action ? { 'Content-Type': 'application/json' } : {}) },
    ...(action ? { body: JSON.stringify(action) } : {}),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || 'Checkout is temporarily unavailable. Open your order to try again.');
  return result as T;
}
