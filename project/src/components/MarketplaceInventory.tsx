import { useState } from 'react';
import { ArrowUpRight, ImageOff } from 'lucide-react';
import { useStoreInventory, type Channel, type Listing } from '../config/storeInventory';
import { siteConfig } from '../config/site';

const labels = { ebay: 'eBay', facebook: 'Facebook Marketplace', catalog: 'Meta business catalog' };

function ListingCard({ source, item }: { source: Channel; item: Listing }) {
  const [failedImage, setFailedImage] = useState('');
  const destination = source === 'catalog' ? new URL(item.url).hostname : labels[source];
  return (
    <li className="min-w-0">
      <a
        href={item.url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--studio-line)] bg-white [overflow-wrap:anywhere] hover:border-[var(--studio-accent)]"
      >
        <div className="relative flex aspect-[4/3] items-center justify-center bg-[var(--studio-surface)]">
          {item.image && item.image !== failedImage ? (
            <img
              src={item.image} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-contain" onError={event => setFailedImage(event.currentTarget.src)}
            />
          ) : (
            <span className="inline-flex items-center gap-2 text-sm text-slate-600">
              <ImageOff className="h-5 w-5" aria-hidden="true" /> Photo unavailable
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-3 p-5">
          <h3 className="text-lg font-semibold leading-snug">{item.title}</h3>
          <div className="mt-auto">
            {item.auction === true ? (
              <p className="font-semibold">Auction</p>
            ) : typeof item.price === 'string' && item.price && (
              <p className="text-xl font-bold">{item.price}</p>
            )}
            <span className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-[var(--studio-accent)]">
              View on {destination} <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </span>
          </div>
        </div>
      </a>
    </li>
  );
}

export default function MarketplaceInventory() {
  const { sources, facebookManaged } = useStoreInventory();
  if (!sources.length && !facebookManaged) return null;
  return (
    <div id="marketplace-listings" className="studio-container pb-10">
      {sources.map(({ source, checkedAt, items }) => (
        <section key={source} aria-label={labels[source]} className="mb-8 border-t border-[var(--studio-line)] pt-6">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-2xl font-bold tracking-tight">{labels[source]}</h2>
            <p className="text-sm text-slate-600">
              {source === 'facebook' ? 'Latest update' : 'Last checked'} <time dateTime={checkedAt}>{new Date(checkedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</time>
            </p>
          </div>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {items.map(item => <ListingCard key={item.id} source={source} item={item} />)}
          </ul>
        </section>
      ))}
      <div className="flex flex-wrap gap-x-6">
        <a className="studio-inline-link" href={siteConfig.marketplaceUrl} target="_blank" rel="noopener noreferrer">
          Facebook Marketplace profile <ArrowUpRight size={17} aria-hidden="true" />
        </a>
        <a className="studio-inline-link" href={siteConfig.phoneHref}>Call to confirm stock</a>
      </div>
    </div>
  );
}
