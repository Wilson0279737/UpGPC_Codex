import { useEffect, useState } from 'react';

export type GpuPrices = Record<string, { priceCents: number; checkedAt: string }>;

const emptyPrices: GpuPrices = {};
const pollMs = 5 * 60 * 1000;

function readPrices(value: unknown, now: number) {
  if (!value || typeof value !== 'object' || !('expiresAt' in value) || !('prices' in value)) return;
  if (typeof value.expiresAt !== 'string' || !value.prices || typeof value.prices !== 'object') return;
  const deadline = Date.parse(value.expiresAt);
  if (!Number.isFinite(deadline) || deadline <= now || deadline > now + 2 * 60 * 60 * 1000) return;
  const prices = Object.fromEntries(Object.entries(value.prices).filter(([, price]) => {
    if (!price || typeof price !== 'object' || !Number.isSafeInteger(price.priceCents) || price.priceCents <= 0 ||
      typeof price.checkedAt !== 'string') return false;
    const checked = Date.parse(price.checkedAt);
    return Number.isFinite(checked) && checked <= now + 60000 && checked < deadline;
  })) as GpuPrices;
  return { prices, deadline };
}

export function useGpuPrices() {
  const [prices, setPrices] = useState<GpuPrices>(emptyPrices);

  useEffect(() => {
    const controller = new AbortController();
    let refreshTimer: number;
    let expiryTimer: number;

    async function refresh() {
      try {
        const response = await fetch('/api/build-gpu-prices', { cache: 'no-store', signal: controller.signal });
        const result = response.ok ? readPrices(await response.json(), Date.now()) : undefined;
        if (!controller.signal.aborted) {
          window.clearTimeout(expiryTimer);
          setPrices(result?.prices ?? emptyPrices);
          if (result) expiryTimer = window.setTimeout(() => setPrices(emptyPrices), Math.max(0, result.deadline - Date.now()));
        }
      } catch {
        if (!controller.signal.aborted) setPrices(emptyPrices);
      } finally {
        if (!controller.signal.aborted) refreshTimer = window.setTimeout(refresh, pollMs);
      }
    }

    void refresh();
    return () => {
      controller.abort();
      window.clearTimeout(refreshTimer);
      window.clearTimeout(expiryTimer);
    };
  }, []);

  return prices;
}
