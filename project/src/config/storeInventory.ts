import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { inventory, type ListedProduct } from './inventory';

export type Channel = 'ebay' | 'facebook' | 'catalog';
export type Listing = {
  id: string;
  title: string;
  url: string;
  image?: string;
  price?: string;
  auction?: boolean;
  endsAt?: string;
};
type Snapshot = { source: Channel; checkedAt: string; expiresAt: string; items: Listing[] };
type Feed = { managedFacebookIds: string[]; sources: Snapshot[] };

function httpsUrl(value: unknown) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port ? url : null;
  } catch {
    return null;
  }
}

function listingImage(value: unknown) {
  const url = httpsUrl(value);
  if (!url) return;
  if (url.hostname === 'upgradegamingpcs.com' || url.hostname === 'www.upgradegamingpcs.com'
    || /\.(ebayimg\.com|fbcdn\.net|fbsbx\.com|cdninstagram\.com)$/.test(url.hostname)) return url.href;
}

function validListing(source: Channel, item: Listing, now: number) {
  if (typeof item?.id !== 'string' || !item.id || typeof item.title !== 'string' || !item.title.trim()) return false;
  if (item.endsAt !== undefined && !(Date.parse(item.endsAt) > now)) return false;
  const url = httpsUrl(item.url);
  if (!url) return false;
  if (source === 'ebay') return url.hostname === 'www.ebay.com' && /^\/itm\/(\d+)\/?$/.exec(url.pathname)?.[1] === item.id;
  if (source === 'facebook') return url.hostname === 'www.facebook.com' && /^\/marketplace\/item\/(\d+)\/?$/.exec(url.pathname)?.[1] === item.id;
  return source === 'catalog';
}

function currentFeed(feed: Feed): Feed {
  const now = Date.now();
  const sources = feed.sources.flatMap(snapshot => {
    if (!Array.isArray(snapshot?.items) || typeof snapshot.checkedAt !== 'string' || typeof snapshot.expiresAt !== 'string'
      || !Number.isFinite(Date.parse(snapshot.checkedAt)) || !(Date.parse(snapshot.expiresAt) > now)) return [];
    const items = snapshot.items.filter(item => validListing(snapshot.source, item, now))
      .map(item => ({ ...item, image: listingImage(item.image) }));
    return items.length ? [{ ...snapshot, items }] : [];
  });
  // Ownership survives expiry and empty imports, preventing a stale CMS card reappearing.
  return { sources, managedFacebookIds: feed.managedFacebookIds };
}

function usdPrice(value?: string) {
  if (typeof value !== 'string' || !/^\$(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{2})?$/.test(value)) return null;
  const price = Number(value.slice(1).replace(/,/g, ''));
  return Number.isFinite(price) ? price : null;
}

function reconcile({ sources, managedFacebookIds }: Feed) {
  const facebook = sources.find(snapshot => snapshot.source === 'facebook');
  const managed = new Set(managedFacebookIds);
  const matches = new Map(facebook?.items.map(item => [item.id, item]));
  const matched = new Set<string>();
  const products = inventory.flatMap((product): ListedProduct[] => {
    const id = product.marketplaceUrl?.match(/\/marketplace\/item\/(\d+)(?:[/?#]|$)/)?.[1];
    if (!id || !managed.has(id)) return [product];
    const item = matches.get(id);
    if (!item) return [];
    matched.add(id);
    // Keep the shop's specs, warranty and reserved status. Missing prices need confirmation.
    // Per-item expiration preserves the date of an earlier manual check when
    // a different Marketplace ad changes later in the same feed.
    const verified = facebook && item.endsAt
      ? Date.parse(item.endsAt) - (Date.parse(facebook.expiresAt) - Date.parse(facebook.checkedAt))
      : NaN;
    const checkedAt = Number.isFinite(verified) ? new Date(verified).toISOString() : facebook?.checkedAt;
    return [{ ...product, price: usdPrice(item.price), marketplaceVerifiedOn: checkedAt?.slice(0, 10) }];
  });
  const extras = sources.flatMap(snapshot => {
    if (snapshot.source !== 'facebook') return [snapshot];
    const items = snapshot.items.filter(item => !matched.has(item.id));
    return items.length ? [{ ...snapshot, items }] : [];
  });
  return {
    inventory: products,
    sources: extras,
    facebookManaged: managed.size > 0,
    facebookCheckedAt: matched.size ? facebook?.checkedAt : undefined,
  };
}

const initialFeed: Feed = { sources: [], managedFacebookIds: [] };
export const InventoryContext = createContext(reconcile(initialFeed));
export const useStoreInventory = () => useContext(InventoryContext);

// One request per refresh for the entire storefront, including saved and recently viewed PCs.
export function useInventoryFeed(enabled: boolean) {
  const [feed, setFeed] = useState(initialFeed);
  useEffect(() => {
    if (!enabled) return;
    let request: AbortController | undefined;
    async function refresh() {
      if (document.hidden) return;
      request?.abort();
      const controller = new AbortController();
      request = controller;
      const timeout = window.setTimeout(() => controller.abort(), 10000);
      try {
        const response = await fetch('/api/inventory', { cache: 'no-store', signal: controller.signal });
        if (!response.ok) return;
        const data = await response.json();
        if (!controller.signal.aborted && Array.isArray(data?.sources) && Array.isArray(data?.managedFacebookIds)) {
          setFeed(currentFeed(data));
        }
      } catch {
        // Leave the prior feed in place until each source's expiry time.
      } finally {
        window.clearTimeout(timeout);
      }
    }
    function resume() {
      if (document.hidden) return;
      setFeed(currentFeed);
      void refresh();
    }
    void refresh();
    const interval = window.setInterval(refresh, 120000);
    document.addEventListener('visibilitychange', resume);
    return () => {
      request?.abort();
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [enabled]);

  // An auction or snapshot can expire between polls, even when the shop is offline.
  useEffect(() => {
    if (!feed.sources.length) return;
    let deadline = Infinity;
    for (const snapshot of feed.sources) {
      deadline = Math.min(deadline, Date.parse(snapshot.expiresAt));
      for (const item of snapshot.items) {
        if (item.endsAt) deadline = Math.min(deadline, Date.parse(item.endsAt));
      }
    }
    const timeout = window.setTimeout(() => setFeed(currentFeed), Math.min(deadline - Date.now(), 2147483647));
    return () => window.clearTimeout(timeout);
  }, [feed]);
  return useMemo(() => reconcile(feed), [feed]);
}
