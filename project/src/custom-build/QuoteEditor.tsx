import { useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { buttonBaseClass, buttonSizeClasses, buttonToneClasses } from '../components/ui/siteStyles';
import { additionalCategoryLabels, quoteDateRange, type BuildOrder, type Condition, type OrderAction } from './api';
import { buildFeeCents, categories, formatMoney } from './catalog';
import { OrderField } from './OrderSummary';
import { inputClass, sheetClass } from './orderStyles';
import pricing from '../../shared/custom-build-pricing.json';

type PartDraft = { category: string; model: string; condition: Condition; cost: string; price: string };
const categoryOptions = [...categories.map(({ id, label }) => ({ id, label })), ...Object.entries(additionalCategoryLabels).map(([id, label]) => ({ id, label }))];
const smallButton = `${buttonBaseClass} ${buttonSizeClasses.sm} ${buttonToneClasses.secondary}`;
const saveButton = `${buttonBaseClass} ${buttonSizeClasses.md} ${buttonToneClasses.primary} disabled:opacity-50`;
const cents = (value: string) => Math.round(Number(value) * 100);
const usdInput = (cents: number) => (cents / 100).toFixed(2);

export default function QuoteEditor({ order, busy, onSave }: {
  order: BuildOrder; busy: boolean; onSave: (action: OrderAction) => void;
}) {
  const quote = order.quote;
  const { today, nextDay } = quoteDateRange();
  const [parts, setParts] = useState<PartDraft[]>(() => quote?.parts.map(part => ({
    category: part.category, model: part.model, condition: part.condition,
    cost: part.landedCostCents === undefined ? '' : usdInput(part.landedCostCents), price: usdInput(part.priceCents),
  })) ?? order.request.parts.map(part => ({ category: part.category, model: part.model, condition: 'new', cost: '', price: '' })));
  const [markup, setMarkup] = useState(String(pricing.defaultMarkupPercent));
  const [shipping, setShipping] = useState(quote ? usdInput(quote.shippingCents) : '');
  const [tax, setTax] = useState(quote ? usdInput(quote.taxCents) : '0');
  const [deposit, setDeposit] = useState(quote ? usdInput(quote.depositCents) : '');
  const [expiresOn, setExpiresOn] = useState(quote && quote.expiresOn >= today && quote.expiresOn <= nextDay ? quote.expiresOn : nextDay);
  const [readyBy, setReadyBy] = useState(quote?.readyBy ?? '');
  const [notes, setNotes] = useState(quote?.notes ?? '');
  const [depositLink, setDepositLink] = useState('');
  const [costsVerified, setCostsVerified] = useState(false);
  const [onTimeLink, setOnTimeLink] = useState(false);
  const [retiredLink, setRetiredLink] = useState(false);
  const pickup = order.request.fulfillment === 'pickup';
  const availableCategories = categoryOptions.filter(category => !parts.some(part => part.category === category.id));
  const partTotal = parts.reduce((sum, part) => sum + cents(part.price), 0);
  const knownCost = parts.filter(part => part.cost.trim() !== '').length;
  const contributionBeforeExpenses = partTotal + buildFeeCents - parts.reduce((sum, part) => sum + cents(part.cost), 0);
  const shippingCents = pickup ? 0 : cents(shipping);
  const total = partTotal + buildFeeCents + shippingCents + cents(tax);

  function updatePart(index: number, change: Partial<PartDraft>) {
    setParts(previous => previous.map((part, partIndex) => partIndex === index ? { ...part, ...change } : part));
  }

  function addPart() {
    const category = availableCategories[0];
    if (category) setParts(previous => [...previous, { category: category.id, model: '', condition: 'new', cost: '', price: '' }]);
  }

  function applyMarkup() {
    const basePoints = Math.round(Number(markup) * 100);
    setParts(previous => previous.map(part => part.cost.trim() === '' ? part : {
      ...part, price: usdInput(Math.max(1, Math.ceil(cents(part.cost) * (10000 + basePoints) / 10000))),
    }));
  }

  function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!costsVerified) return;
    onSave({
      action: 'quote',
      quote: {
        parts: parts.map(part => ({ category: part.category, model: part.model, condition: part.condition,
          priceCents: cents(part.price), landedCostCents: cents(part.cost) })),
        costsVerified: true,
        shippingCents, taxCents: cents(tax), depositCents: cents(deposit), expiresOn, readyBy, notes: notes.trim() || undefined,
      },
      depositLink: depositLink.trim() || undefined,
      depositLinkExpiresOnTime: onTimeLink,
      previousDepositLinkVoided: retiredLink,
    });
  }

  return (
    <form className={sheetClass} onSubmit={publish} aria-label="Prepare quote">
      <h2 className="text-xl font-semibold">{quote ? 'Revise the quote' : 'Prepare the quote'}</h2>
      <p className="mt-2 text-sm text-purple-100">Verify stock, exact part models and conditions, and arrival dates with your suppliers. Record the customer’s confirmed destination before quoting shipping.</p>
      <fieldset disabled={busy} className="mt-5 grid min-w-0 gap-3">
        <legend className="mb-2 text-sm font-semibold text-white">Part prices</legend>
        <div className="flex flex-wrap items-end gap-2 rounded-lg bg-purple-900/35 p-3">
          <div className="w-28"><OrderField label="Markup %"><input className={inputClass} type="number" min={pricing.minimumMarkupPercent} max="100" step="0.1" value={markup} onChange={event => setMarkup(event.target.value)} /></OrderField></div>
          <button type="button" className={smallButton} disabled={knownCost === 0 || Number(markup) < pricing.minimumMarkupPercent || Number(markup) > 100} onClick={applyMarkup}>Apply to entered costs</button>
          <p className="w-full text-xs text-purple-100">Enter what each part costs you, including inbound shipping and any acquisition tax. Only staff can see these costs.</p>
        </div>
        {parts.map((part, index) => (
          <div key={index} className="grid min-w-0 gap-3 rounded-xl border border-purple-300/25 p-3 sm:grid-cols-2">
            <OrderField label={`Part ${index + 1} category`}>
              <select className={inputClass} value={part.category} onChange={event => updatePart(index, { category: event.target.value })}>
                {categoryOptions.filter(option => option.id === part.category || availableCategories.some(category => category.id === option.id)).map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
              </select>
            </OrderField>
            <OrderField label={`Part ${index + 1} exact model`}><input className={inputClass} required maxLength={160} value={part.model} onChange={event => updatePart(index, { model: event.target.value })} /></OrderField>
            <OrderField label={`Part ${index + 1} condition`}>
              <select className={inputClass} value={part.condition} onChange={event => updatePart(index, { condition: event.target.value as Condition })}>
                <option value="new">New</option>
                {order.request.allowTestedParts && <><option value="open-box">Open box</option><option value="tested-used">Tested used</option></>}
              </select>
            </OrderField>
            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              <OrderField label="Landed cost ($)"><input className={inputClass} type="number" min="0" step="0.01" required value={part.cost} onChange={event => updatePart(index, { cost: event.target.value })} /></OrderField>
              <OrderField label="Selling price ($)"><input className={inputClass} type="number"
                min={usdInput(Math.max(1, Math.ceil(cents(part.cost) * (100 + pricing.minimumMarkupPercent) / 100)))}
                step="0.01" required value={part.price} onChange={event => updatePart(index, { price: event.target.value })} /></OrderField>
            </div>
            <button type="button" className="inline-flex min-h-11 w-fit items-center gap-1.5 px-1 text-sm text-purple-100 hover:text-white" aria-label={`Remove part ${index + 1}`} onClick={() => setParts(previous => previous.filter((_, partIndex) => partIndex !== index))}><Trash2 className="h-4 w-4" aria-hidden="true" /> Remove part</button>
          </div>
        ))}
        {availableCategories.length > 0 && <button type="button" className={`${smallButton} w-fit`} onClick={addPart}><Plus className="h-4 w-4" aria-hidden="true" /> Add part</button>}
      </fieldset>
      <fieldset disabled={busy} className="mt-5 grid min-w-0 gap-3 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold text-white">Fulfillment and payment</legend>
        {!pickup && <OrderField label="Protected shipping ($)"><input className={inputClass} type="number" min="0.01" step="0.01" required value={shipping} onChange={event => setShipping(event.target.value)} /></OrderField>}
        <OrderField label="Tax ($)"><input className={inputClass} type="number" min="0" step="0.01" required value={tax} onChange={event => setTax(event.target.value)} /></OrderField>
        <OrderField label="Deposit credited to order ($)"><input className={inputClass} type="number" min="0.01" max={Math.max(0.01, (total - 1) / 100)} step="0.01" required value={deposit} onChange={event => setDeposit(event.target.value)} /></OrderField>
        <OrderField label={pickup ? 'Pickup-ready date' : 'Ships by'}><input className={`${inputClass} [color-scheme:dark]`} type="date" required value={readyBy} onChange={event => setReadyBy(event.target.value)} /></OrderField>
        <OrderField label="Last valid quote date (Michigan time)"><input className={`${inputClass} [color-scheme:dark]`} type="date" required min={today} max={nextDay} value={expiresOn} onChange={event => setExpiresOn(event.target.value)} /></OrderField>
        <div className="sm:col-span-2"><OrderField label="Hosted deposit link (optional)"><input className={inputClass} type="url" placeholder="https://" value={depositLink} onChange={event => setDepositLink(event.target.value)} /></OrderField></div>
        <p className="text-sm text-purple-100 sm:col-span-2">If using iPOSpays, send the deposit link from CloudPOS after the customer accepts this quote.</p>
        {depositLink.trim() && <label className="flex items-start gap-2 text-sm text-purple-100 sm:col-span-2">
          <input type="checkbox" required checked={onTimeLink} onChange={event => setOnTimeLink(event.target.checked)} className="mt-1" />
          I verified that the hosted link is for this deposit and will expire by the quote deadline.
        </label>}
        {order.depositLink && <label className="flex items-start gap-2 text-sm text-purple-100 sm:col-span-2">
          <input type="checkbox" required checked={retiredLink} onChange={event => setRetiredLink(event.target.checked)} className="mt-1" />
          I checked the provider and confirmed the old deposit link is unpaid and expired or voided.
        </label>}
        <div className="sm:col-span-2"><OrderField label="Customer-facing quote notes"><textarea className={inputClass} rows={3} maxLength={1500} value={notes} onChange={event => setNotes(event.target.value)} /></OrderField></div>
      </fieldset>
      <label className="mt-4 flex items-start gap-2 text-sm text-purple-100">
        <input type="checkbox" required disabled={busy} checked={costsVerified} onChange={event => setCostsVerified(event.target.checked)} className="mt-1" />
        I verified every landed cost and secured the exact parts at those costs through the quote deadline.
      </label>
      <dl className="mt-5 grid gap-2 border-t border-purple-300/25 pt-4 text-sm">
        <div className="flex justify-between gap-3"><dt>Assembly and testing</dt><dd>{formatMoney(buildFeeCents)}</dd></div>
        {knownCost === parts.length && knownCost > 0 && <div className="flex justify-between gap-3 text-purple-100"><dt>Part margin and assembly before expenses</dt><dd>{formatMoney(contributionBeforeExpenses)}</dd></div>}
        <div className="flex justify-between gap-3 font-semibold"><dt>Customer total in USD</dt><dd>{formatMoney(total)}</dd></div>
      </dl>
      <button type="submit" className={`${saveButton} mt-4`} disabled={busy || parts.length === 0}>{busy ? 'Saving…' : 'Publish quote'}</button>
    </form>
  );
}
