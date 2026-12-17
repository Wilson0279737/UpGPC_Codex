import { useEffect } from 'react';
import { inventory, type ListedProduct } from '../config/inventory';

// Only public IDs for currently listed PCs, in the current tab. Storage can
// be blocked, corrupt or left over from a previous inventory revision.
const key = 'upgrade-recent-pcs';
export const recentEvent = 'upgrade:recent-changed';

export function readRecent(products = inventory) {
  try {
    const ids: unknown = JSON.parse(sessionStorage.getItem(key) || '[]');
    if (Array.isArray(ids)) {
      return Array.from(new Set(ids)).slice(0, 4)
        .map(id => products.find(pc => pc.id === id))
        .filter((pc): pc is ListedProduct => Boolean(pc));
    }
  } catch { /* No browsing history is required for shopping. */ }
  return [];
}

export function clearRecent() {
  try { sessionStorage.removeItem(key); } catch { /* Storage is optional. */ }
  window.dispatchEvent(new Event(recentEvent));
}

export function useRecordView(product?: ListedProduct) {
  const id = product?.status === 'sold' ? undefined : product?.id;
  useEffect(() => {
    if (!id) return;
    try {
      const ids = readRecent().map(pc => pc.id).filter(previous => previous !== id);
      sessionStorage.setItem(key, JSON.stringify([id, ...ids].slice(0, 4)));
      window.dispatchEvent(new Event(recentEvent));
    } catch { /* Storage is optional. */ }
  }, [id]);
}
