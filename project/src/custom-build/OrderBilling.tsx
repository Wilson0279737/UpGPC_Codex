import { Download, FileText, Printer } from 'lucide-react';
import ActionLink from '../components/ui/ActionLink';
import { buttonBaseClass, buttonSizeClasses, buttonToneClasses } from '../components/ui/siteStyles';
import { siteConfig } from '../config/site';
import { conditionLabels, formatDate, formatQuoteDeadline, statusLabels, type BuildOrder } from './api';
import { formatMoney } from './catalog';
import { QuoteSummary } from './OrderSummary';
import { categoryLabel, sheetClass } from './orderStyles';

export function PaymentRecord({ order }: { order: BuildOrder }) {
  const quote = order.quote;
  if (!quote) return null;
  const records = [
    { label: 'Deposit', cents: quote.depositCents, date: order.depositPaidAt, receipt: order.depositReceiptLink },
    { label: 'Balance', cents: quote.totalCents - quote.depositCents, date: order.balancePaidAt, receipt: order.balanceReceiptLink },
  ].filter(payment => payment.date);

  return (
    <section className={sheetClass} aria-labelledby="payments-heading">
      <h2 id="payments-heading" className="flex items-center gap-2 text-xl font-semibold"><FileText className="h-5 w-5 text-purple-300" aria-hidden="true" /> Confirmed payments</h2>
      {records.length ? (
        <ul className="mt-3 divide-y divide-purple-300/20">
          {records.map(payment => (
            <li key={payment.label} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <p><strong>{payment.label} · {formatMoney(payment.cents)}</strong><span className="block text-purple-100">{payment.date && formatDate(payment.date)}</span></p>
              {payment.receipt && <ActionLink href={payment.receipt} external variant="secondary" size="sm" className="print-hide">{payment.label} receipt</ActionLink>}
            </li>
          ))}
        </ul>
      ) : <p className="mt-3 text-sm text-purple-100">Your shop-confirmed payments will appear here.</p>}
      <p className="mt-3 text-sm leading-relaxed text-purple-100">This statement includes the shop’s payment records. The payment provider issues transaction receipts.{order.status === 'closed' ? ' Contact the shop for the final balance or refund record on this closed order.' : ''}</p>
    </section>
  );
}

function downloadStatement(order: BuildOrder) {
  const quote = order.quote;
  if (!quote) return;
  const policies = order.acceptedTerms ?? quote.termsSections ?? [];
  const statement = [
    siteConfig.name,
    '8048 Miller Rd Ste B, Swartz Creek, MI 48473',
    siteConfig.phone,
    '', order.acceptedAt ? 'ORDER STATEMENT' : 'BUILD QUOTE',
    `Order ${order.id}`,
    `Customer: ${order.request.name} <${order.request.email}>`,
    `Status: ${statusLabels[order.status]}`,
    order.acceptedAt ? `Accepted: ${formatDate(order.acceptedAt)}` : `Quote expires: ${formatQuoteDeadline(quote)}`,
    `${order.request.fulfillment === 'pickup' ? 'Pickup-ready date' : 'Ships by'}: ${formatDate(quote.readyBy)}`,
    '', 'ITEMIZED CHARGES (USD)',
    ...quote.parts.map(part => `${categoryLabel(part.category)}: ${part.model} (${conditionLabels[part.condition]}) — ${formatMoney(part.priceCents)}`),
    `Assembly and testing: ${formatMoney(quote.buildFeeCents)}`,
    `${order.request.fulfillment === 'pickup' ? 'Showroom pickup' : 'Protected shipping and signature'}: ${formatMoney(quote.shippingCents)}`,
    `Tax: ${formatMoney(quote.taxCents)}`,
    `Total: ${formatMoney(quote.totalCents)}`,
    `Deposit: ${formatMoney(quote.depositCents)}${order.depositPaidAt ? ` (confirmed ${formatDate(order.depositPaidAt)})` : ''}`,
    `Balance payment: ${formatMoney(quote.totalCents - quote.depositCents)}${order.balancePaidAt ? ` (confirmed ${formatDate(order.balancePaidAt)})` : ''}`,
    '', 'This statement is an order record. Your payment provider issues the transaction receipt.',
    ...(order.status === 'closed' ? ['Contact the shop for the final balance or refund record.'] : []),
    ...(quote.notes ? ['', 'QUOTE NOTES', quote.notes] : []),
    ...(policies.length ? ['', `CUSTOM ORDER TERMS ${order.termsVersion ?? quote.termsVersion ?? ''}`,
      ...policies.flatMap(section => ['', section.title, section.text])] : []),
  ].join('\n');
  const url = URL.createObjectURL(new Blob([statement], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `upgpc-order-${order.id}.txt`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 15_000);
}

export function OrderStatement({ order, orderPath, guest }: { order: BuildOrder; orderPath: string; guest: boolean }) {
  const heading = order.acceptedAt ? 'Order statement' : 'Build quote';
  return (
    <article className="print-document mx-auto max-w-3xl px-4 pb-16 pt-28 sm:px-6 sm:pt-32">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="mb-1 text-sm font-semibold text-purple-100">{siteConfig.name}</p>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{heading}</h1>
          <p className="mt-2 break-all text-sm text-purple-100">Order {order.id} · {statusLabels[order.status]}</p>
        </div>
        {order.quote && <div className="print-hide flex flex-wrap gap-2">
          <button type="button" onClick={() => downloadStatement(order)} className={`${buttonBaseClass} ${buttonSizeClasses.sm} ${buttonToneClasses.primary}`}><Download className="h-4 w-4" aria-hidden="true" /> Download statement</button>
          {!guest && <button type="button" onClick={() => window.print()} className={`${buttonBaseClass} ${buttonSizeClasses.sm} ${buttonToneClasses.secondary}`}><Printer className="h-4 w-4" aria-hidden="true" /> Print or save as PDF</button>}
        </div>}
      </div>
      <section className="my-5 grid gap-2 border-y border-purple-300/25 py-4 text-sm text-purple-100 sm:grid-cols-2" aria-label="Statement details">
        <div className="min-w-0"><p className="font-semibold text-white">Customer</p><p className="break-words">{order.request.name}</p><p className="break-all">{order.request.email}</p></div>
        <div><p className="font-semibold text-white">Shop</p><p>8048 Miller Rd Ste B, Swartz Creek, MI 48473</p><p>{siteConfig.phone}</p></div>
      </section>
      <div className="grid gap-4">
        {order.quote && <><QuoteSummary quote={order.quote} fulfillment={order.request.fulfillment} /><PaymentRecord order={order} /></>}
        {!order.quote && <p className={sheetClass}>The itemized quote will appear when the shop confirms your build.</p>}
      </div>
      <ActionLink to={orderPath} variant="secondary" className="print-hide mt-5">Back to order</ActionLink>
    </article>
  );
}
