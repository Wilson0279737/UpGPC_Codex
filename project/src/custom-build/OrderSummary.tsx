import type { ReactNode } from 'react';
import { MapPin, Package, ShieldCheck } from 'lucide-react';
import { conditionLabels, formatDate, formatQuoteDeadline, type BuildOrder, type BuildQuote, type TermsSection } from './api';
import { formatMoney } from './catalog';
import { categoryLabel, sheetClass } from './orderStyles';
import terms from '../../shared/custom-build-terms.json';

export function OrderField({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid min-w-0 gap-1.5 text-sm font-medium text-purple-100"><span>{label}</span>{children}</label>;
}

export function QuoteSummary({ quote, fulfillment }: { quote: BuildQuote; fulfillment: BuildOrder['request']['fulfillment'] }) {
  const priceRows = [
    { label: 'Assembly and testing', price: quote.buildFeeCents },
    { label: fulfillment === 'pickup' ? 'Showroom pickup' : 'Protected shipping and signature', price: quote.shippingCents },
    { label: 'Tax', price: quote.taxCents },
  ];
  return (
    <section className={sheetClass} aria-label="Itemized quote">
      <h2 className="text-xl font-semibold">Your itemized quote</h2>
      <p className="mt-2 text-sm text-purple-100">
        {fulfillment === 'pickup' ? 'Pickup-ready date' : 'Ships by'} <strong className="text-white">{formatDate(quote.readyBy)}</strong>
        <span className="mx-2 text-purple-300/70" aria-hidden="true">·</span>
        Quote expires {formatQuoteDeadline(quote)}
      </p>
      <dl className="mt-5 divide-y divide-purple-300/15">
        {quote.parts.map((part, index) => (
          <div key={`${part.category}.${index}`} className="flex items-start justify-between gap-3 py-2.5 text-sm">
            <dt className="min-w-0 break-words"><span className="block font-semibold text-white">{part.model}</span><span className="text-purple-100">{categoryLabel(part.category)} · {conditionLabels[part.condition]}</span></dt>
            <dd className="shrink-0 tabular-nums">{formatMoney(part.priceCents)}</dd>
          </div>
        ))}
        {priceRows.map(row => (
          <div key={row.label} className="flex justify-between gap-4 py-2.5 text-sm">
            <dt className="text-purple-100">{row.label}</dt><dd className="shrink-0 tabular-nums">{formatMoney(row.price)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-3 py-3 text-lg font-bold">
          <dt>Total in USD</dt><dd className="shrink-0 tabular-nums">{formatMoney(quote.totalCents)}</dd>
        </div>
        <div className="flex justify-between gap-3 py-2.5 text-sm text-purple-100">
          <dt>Deposit</dt><dd className="font-semibold text-white">{formatMoney(quote.depositCents)}</dd>
        </div>
        <div className="flex justify-between gap-3 py-2.5 text-sm text-purple-100">
          <dt>Balance</dt><dd className="font-semibold text-white">{formatMoney(quote.totalCents - quote.depositCents)}</dd>
        </div>
      </dl>
      {quote.notes && <p className="mt-4 whitespace-pre-wrap break-words rounded-xl bg-purple-900/50 p-3 text-sm text-purple-100">{quote.notes}</p>}
    </section>
  );
}

export function FulfillmentDetails({ order }: { order: BuildOrder }) {
  const pickup = order.request.fulfillment === 'pickup';
  const Icon = pickup ? MapPin : Package;
  return (
    <section className={sheetClass} aria-label="Fulfillment details">
      <h2 className="flex items-center gap-2 text-xl font-semibold"><Icon className="h-5 w-5 text-purple-300" aria-hidden="true" />{pickup ? 'Showroom pickup' : 'Protected shipping'}</h2>
      <p className="mt-2 text-sm text-purple-100">
        {pickup ? '8048 Miller Rd Ste B, Swartz Creek, MI 48473' : `Destination ${order.request.country}${order.request.postalCode ? ` · ${order.request.postalCode}` : ''}`}
      </p>
      {order.tracking && <p className="mt-3 break-all text-sm text-white">Tracking {order.tracking}</p>}
      {order.pickupDetails && <p className="mt-3 whitespace-pre-wrap break-words text-sm text-white">{order.pickupDetails}</p>}
    </section>
  );
}

export function BuildTerms({ open = false, sections = terms.sections }: { open?: boolean; sections?: TermsSection[] }) {
  return (
    <details open={open || undefined} className={sheetClass}>
      <summary className="cursor-pointer font-semibold text-white"><ShieldCheck className="mb-0.5 mr-2 inline h-5 w-5 text-purple-300" aria-hidden="true" />Custom order terms and limited warranty</summary>
      <div className="mt-4 space-y-4 text-sm leading-relaxed text-purple-100">
        {sections.map(section => <div key={section.title}><h3 className="font-semibold text-white">{section.title}</h3><p className="mt-1">{section.text}</p></div>)}
      </div>
    </details>
  );
}
