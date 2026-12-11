import { useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { buttonBaseClass, buttonSizeClasses, buttonToneClasses } from '../components/ui/siteStyles';
import { additionalCategoryLabels, quoteDateRange, type BuildOrder, type Condition, type OrderAction } from './api';
import { buildFeeCents, categories, formatMoney } from './catalog';
import { OrderField } from './OrderSummary';
import { inputClass, sheetClass } from './orderStyles';
import pricing from '../../shared/custom-build-pricing.json';
import { minimumPaymentFeeReserveCents, quoteContributionCents } from '../../shared/quote-costs.mjs';

type PartDraft = { category: string; model: string; condition: Condition; cost: string; evidence: string; price: string };
const categoryOptions = [...categories.map(({ id, label }) => ({ id, label })), ...Object.entries(additionalCategoryLabels).map(([id, label]) => ({ id, label }))];
const smallButton = `${buttonBaseClass} ${buttonSizeClasses.sm} ${buttonToneClasses.secondary}`;
const saveButton = `${buttonBaseClass} ${buttonSizeClasses.md} ${buttonToneClasses.primary} disabled:opacity-50`;
const cents = (value: string) => Math.round(Number(value) * 100);
const usdInput = (cents: number) => (cents / 100).toFixed(2);
const costInput = (value?: number) => value === undefined ? '' : usdInput(value);

function requestedPart(category: string, model: string): PartDraft {
  return { category, model, condition: 'new', cost: '', evidence: '', price: '' };
}

export default function QuoteEditor({ order, busy, onSave }: {
  order: BuildOrder; busy: boolean; onSave: (action: OrderAction) => void;
}) {
  const quote = order.quote;
  const { today, nextDay } = quoteDateRange();
  const [parts, setParts] = useState<PartDraft[]>(() => [
    ...(quote?.parts.map(part => ({
      category: part.category, model: part.model, condition: part.condition,
      cost: costInput(part.landedCostCents), evidence: part.costEvidence ?? '', price: usdInput(part.priceCents),
    })) ?? []),
    ...order.request.parts.filter(part => !quote?.parts.some(quoted => quoted.category === part.category))
      .map(part => requestedPart(part.category, part.model)),
  ]);
  const [markup, setMarkup] = useState(String(pricing.defaultMarkupPercent));
  const [shipping, setShipping] = useState(quote ? usdInput(quote.shippingCents) : '');
  const [shippingCost, setShippingCost] = useState(costInput(quote?.costBudget?.shippingCostCents));
  const [otherCost, setOtherCost] = useState(costInput(quote?.costBudget?.otherCostCents));
  const [feeReserve, setFeeReserve] = useState(costInput(quote?.costBudget?.paymentFeeReserveCents));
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
  const requestedCategories = new Set(order.request.parts.map(part => part.category));
  const availableCategories = categoryOptions.filter(category => !parts.some(part => part.category === category.id));
  const partTotal = parts.reduce((sum, part) => sum + cents(part.price), 0);
  const knownCost = parts.filter(part => cents(part.cost) > 0).length;
  const shippingCents = pickup ? 0 : cents(shipping);
  const taxCents = cents(tax);
  const depositCents = cents(deposit);
  const total = partTotal + buildFeeCents + shippingCents + taxCents;
  const minimumFeeReserve = minimumPaymentFeeReserveCents(depositCents, total);
  const costBudget = {
    shippingCostCents: pickup ? 0 : cents(shippingCost),
    otherCostCents: cents(otherCost),
    paymentFeeReserveCents: feeReserve.trim() ? cents(feeReserve) : minimumFeeReserve,
  };
  const contribution = quoteContributionCents({
    totalCents: total, taxCents, costBudget, parts: parts.map(part => ({ landedCostCents: cents(part.cost) })),
  });
  const showCostReview = parts.length > 0 && parts.length === knownCost && !!otherCost.trim() &&
    (pickup || cents(shippingCost) > 0) && Number.isFinite(contribution);

  function updatePart(index: number, change: Partial<PartDraft>) {
    const changedPart = change.category !== undefined || change.model !== undefined || change.condition !== undefined;
    setParts(previous => previous.map((part, partIndex) => partIndex === index
      ? { ...part, ...(changedPart ? { cost: '', evidence: '', price: '' } : {}), ...change } : part));
    setCostsVerified(false);
  }

  function addPart() {
    const category = availableCategories[0];
    if (category) {
      setParts(previous => [...previous, requestedPart(category.id, '')]);
      setCostsVerified(false);
    }
  }

  function applyMarkup() {
    const basePoints = Math.round(Number(markup) * 100);
    setParts(previous => previous.map(part => part.cost.trim() === '' ? part : {
      ...part, price: usdInput(Math.max(1, Math.ceil(cents(part.cost) * (10000 + basePoints) / 10000))),
    }));
    setCostsVerified(false);
  }

  function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!costsVerified || !showCostReview || contribution < 0) return;
    onSave({
      action: 'quote',
      quote: {
        parts: parts.map(part => ({ category: part.category, model: part.model, condition: part.condition,
          priceCents: cents(part.price), landedCostCents: cents(part.cost), costEvidence: part.evidence.trim() })),
        costsVerified: true,
        shippingCents, taxCents, depositCents, costBudget, expiresOn, readyBy, notes: notes.trim() || undefined,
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
          <p className="w-full text-xs text-purple-100">Include inbound freight and acquisition tax in each cost. For a trade-in with no cash cost, use a verified replacement cost. Only staff see costs and references.</p>
        </div>
        {parts.map((part, index) => (
          <div key={index} className="grid min-w-0 gap-3 rounded-xl border border-purple-300/25 p-3 sm:grid-cols-2">
            <OrderField label={`Part ${index + 1} category`}>
              <select className={inputClass} value={part.category} disabled={requestedCategories.has(part.category)} onChange={event => updatePart(index, { category: event.target.value })}>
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
              <OrderField label="Landed cost ($)"><input className={inputClass} type="number" min="0.01" step="0.01" required value={part.cost} onChange={event => updatePart(index, { cost: event.target.value })} /></OrderField>
              <OrderField label="Selling price ($)"><input className={inputClass} type="number"
                min={usdInput(Math.max(1, Math.ceil(cents(part.cost) * (100 + pricing.minimumMarkupPercent) / 100)))}
                step="0.01" required value={part.price} onChange={event => updatePart(index, { price: event.target.value })} /></OrderField>
            </div>
            <div className="sm:col-span-2"><OrderField label={'Purchase or stock reference for part ' + (index + 1)}>
              <input className={inputClass} minLength={3} maxLength={160} placeholder="Invoice, stock ID, or supplier reservation" required value={part.evidence} onChange={event => updatePart(index, { evidence: event.target.value })} />
            </OrderField></div>
            {!requestedCategories.has(part.category) && <button type="button" className="inline-flex min-h-11 w-fit items-center gap-1.5 px-1 text-sm text-purple-100 hover:text-white"
              aria-label={'Remove part ' + (index + 1)} onClick={() => { setParts(previous => previous.filter((_, partIndex) => partIndex !== index)); setCostsVerified(false); }}><Trash2 className="h-4 w-4" aria-hidden="true" /> Remove part</button>}
          </div>
        ))}
        {availableCategories.length > 0 && <button type="button" className={`${smallButton} w-fit`} onClick={addPart}><Plus className="h-4 w-4" aria-hidden="true" /> Add part</button>}
      </fieldset>
      <fieldset disabled={busy} className="mt-5 grid min-w-0 gap-3 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold text-white">Fulfillment and payment</legend>
        {!pickup && <>
          <OrderField label="Protected shipping cost to shop ($)"><input className={inputClass} type="number" min="0.01" step="0.01" required value={shippingCost} onChange={event => { setShippingCost(event.target.value); setCostsVerified(false); }} /></OrderField>
          <OrderField label="Protected shipping charged ($)"><input className={inputClass} type="number" min={usdInput(Math.max(1, costBudget.shippingCostCents))} step="0.01" required value={shipping} onChange={event => { setShipping(event.target.value); setCostsVerified(false); }} /></OrderField>
        </>}
        <OrderField label="Labor, warranty and other costs ($)"><input className={inputClass} type="number" min="0" step="0.01" required value={otherCost} onChange={event => { setOtherCost(event.target.value); setCostsVerified(false); }} /></OrderField>
        <OrderField label="Payment fee reserve ($)"><input className={inputClass} type="number" min={Number.isFinite(minimumFeeReserve) ? usdInput(minimumFeeReserve) : '0'}
          step="0.01" placeholder={Number.isFinite(minimumFeeReserve) ? usdInput(minimumFeeReserve) : 'Calculated after deposit'} value={feeReserve} onChange={event => { setFeeReserve(event.target.value); setCostsVerified(false); }} /></OrderField>
        <p className="text-sm text-purple-100 sm:col-span-2">The default reserve is 5% plus 50¢ per payment. Enter more if your processor charges could exceed that amount.</p>
        <OrderField label="Tax ($)"><input className={inputClass} type="number" min="0" step="0.01" required value={tax} onChange={event => { setTax(event.target.value); setCostsVerified(false); }} /></OrderField>
        <OrderField label="Deposit credited to order ($)"><input className={inputClass} type="number" min="0.01" max={Math.max(0.01, (total - 1) / 100)} step="0.01" required value={deposit} onChange={event => { setDeposit(event.target.value); setCostsVerified(false); }} /></OrderField>
        <OrderField label={pickup ? 'Pickup-ready date' : 'Ships by'}><input className={`${inputClass} [color-scheme:dark]`} type="date" required value={readyBy} onChange={event => { setReadyBy(event.target.value); setCostsVerified(false); }} /></OrderField>
        <OrderField label="Last valid quote date (Michigan time)"><input className={`${inputClass} [color-scheme:dark]`} type="date" required min={today} max={nextDay} value={expiresOn} onChange={event => { setExpiresOn(event.target.value); setCostsVerified(false); }} /></OrderField>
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
        I included every part and order cost, verified the fee reserve, and secured the parts at these costs through the quote deadline.
      </label>
      <dl className="mt-5 grid gap-2 border-t border-purple-300/25 pt-4 text-sm">
        <div className="flex justify-between gap-3"><dt>Assembly and testing</dt><dd>{formatMoney(buildFeeCents)}</dd></div>
        {showCostReview && <div className="flex justify-between gap-3 text-purple-100"><dt>After entered costs and reserve</dt><dd>{formatMoney(contribution)}</dd></div>}
        <div className="flex justify-between gap-3 font-semibold"><dt>Customer total in USD</dt><dd>{formatMoney(total)}</dd></div>
      </dl>
      {showCostReview && contribution < 0 && <p role="status" className="mt-3 text-sm text-rose-200">This quote is {formatMoney(-contribution)} below your entered costs and reserve. Update the pricing before publishing.</p>}
      <button type="submit" className={`${saveButton} mt-4`} disabled={busy || parts.length === 0 || (showCostReview && contribution < 0)}>{busy ? 'Saving…' : 'Publish quote'}</button>
    </form>
  );
}
