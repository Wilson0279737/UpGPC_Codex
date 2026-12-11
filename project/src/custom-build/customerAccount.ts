import type { BuildStatus, Fulfillment } from './api';

export type Customer = { id: string; email: string; name?: string; staff?: boolean };
export type SavedOrder = {
  id: string;
  createdAt: string;
  updatedAt: string;
  fulfillment: Fulfillment;
  status: BuildStatus;
  totalCents?: number;
};
export type AccountState = { available: boolean; customer: Customer | null; orders: SavedOrder[] };

async function accountFetch<T>(init: RequestInit = {}): Promise<T> {
  const response = await fetch('/api/customer-account', {
    ...init, credentials: 'same-origin', cache: 'no-store', referrerPolicy: 'no-referrer',
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || 'Account services are temporarily unavailable. Please try again.');
  return data;
}

export const getAccount = (signal?: AbortSignal) => accountFetch<AccountState>({ signal });
export const claimOrder = (order: { id: string; token: string }) => accountFetch<{ ok: true; orderId: string }>({
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'claim', ...order }),
});
