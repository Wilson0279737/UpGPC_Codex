import { useEffect, useState, type FormEvent } from 'react';
import { ArrowUpRight, LockKeyhole, RefreshCw } from 'lucide-react';
import ActionLink from '../components/ui/ActionLink';
import { buttonBaseClass, buttonSizeClasses, buttonToneClasses } from '../components/ui/siteStyles';
import { formatDate, formatQuoteDeadline, getOrder, getOrders, privateOrderPath, statusLabels, updateOrder, type BuildOrder, type OrderAction, type OrderSummary, type StaffCheckoutPayment } from '../custom-build/api';
import { FulfillmentDetails, OrderField, QuoteSummary } from '../custom-build/OrderSummary';
import { categoryLabel, inputClass, sheetClass } from '../custom-build/orderStyles';
import { formatMoney } from '../custom-build/catalog';
import { isIpospaysLink } from '../custom-build/iposPayments';
import QuoteEditor from '../custom-build/QuoteEditor';
import { getAccount } from '../custom-build/customerAccount';
import { useAuth } from '../auth/AuthProvider';
import { minimumPaymentFeeReserveCents } from '../../shared/quote-costs.mjs';

const primaryButton = `${buttonBaseClass} ${buttonSizeClasses.sm} ${buttonToneClasses.primary} disabled:opacity-50`;
const secondaryButton = `${buttonBaseClass} ${buttonSizeClasses.sm} ${buttonToneClasses.secondary} disabled:opacity-50`;
type SaveAction = (action: OrderAction) => Promise<boolean>;
const paymentMethods: Record<StaffCheckoutPayment['method'], string> = {
  'card-wallet': 'Stripe card or wallet', 'cash-app': 'Cash App Pay via Stripe', paypal: 'PayPal', venmo: 'Venmo via PayPal',
};
const checkoutStates: Record<StaffCheckoutPayment['state'], string> = {
  starting: 'Opening', open: 'Awaiting confirmation', paid: 'Payment verified', retry: 'Ended without payment',
};

function checkoutIsActive(payment?: StaffCheckoutPayment) {
  return payment?.state === 'starting' || payment?.state === 'open';
}

function CheckoutPayments({ payments }: { payments: NonNullable<BuildOrder['staffCheckout']> }) {
  return (
    <section className={sheetClass} aria-label="Online payments">
      <h2 className="text-xl font-semibold">Online payments</h2>
      <dl className="mt-3 space-y-3 text-sm text-purple-100">
        {(['deposit', 'balance'] as const).map(phase => {
          const payment = payments[phase];
          if (!payment) return null;
          return (
            <div key={phase}>
              <dt className="font-semibold text-white">{phase === 'deposit' ? 'Deposit' : 'Balance'}</dt>
              <dd>{paymentMethods[payment.method]} · {checkoutStates[payment.state]}</dd>
              {payment.reference && <dd>Provider reference <code className="break-all">{payment.reference}</code></dd>}
            </div>
          );
        })}
      </dl>
    </section>
  );
}

function CardSaleInstructions({ cents, deadline }: { cents: number; deadline?: string }) {
  return (
    <div className="mt-3 space-y-1.5 text-sm text-purple-100">
      <p>In CloudPOS, choose Quick Pay → Send Payment Link → Sale. Enter <strong className="text-white">{formatMoney(cents)}</strong> and match the final total in USD.</p>
      {deadline && <p>The deposit link must expire by <strong className="text-white">{deadline}</strong>. If the one-day link would run past that time, refresh the quote before sending it.</p>}
      <ActionLink href="https://portal.ipospays.com/" external size="sm" variant="secondary">Open iPOSpays <ArrowUpRight className="h-4 w-4" aria-hidden="true" /></ActionLink>
    </div>
  );
}

function CardConfirmationFields({ disabled, deposit = false }: { disabled: boolean; deposit?: boolean }) {
  return (
    <>
      <p className="text-sm text-purple-100">Open the invoice in CloudPOS and view the matching approved sale. Enter the USD total charged and the processor’s transaction reference.</p>
      <OrderField label="Amount charged ($)"><input name="amountCharged" className={inputClass} type="number" min="0.01" step="0.01" required disabled={disabled} /></OrderField>
      <OrderField label="iPOSpays transaction reference"><input name="processorReference" className={inputClass} type="text" maxLength={100} autoComplete="off" required disabled={disabled} /></OrderField>
      {deposit && <OrderField label="Payment date and time (this device’s time zone)">
        <input name="processorPaidAt" className={`${inputClass} [color-scheme:dark]`} type="datetime-local" step={1} required disabled={disabled} />
      </OrderField>}
    </>
  );
}

function confirmationDetails(form: FormData) {
  const paidAt = new Date(String(form.get('processorPaidAt') ?? ''));
  return {
    receiptUrl: String(form.get('receiptUrl') ?? '').trim() || undefined,
    ...(form.has('amountCharged') ? {
      amountCents: Math.round(Number(form.get('amountCharged')) * 100),
      processorReference: String(form.get('processorReference') ?? '').trim(),
      processorPaidAt: Number.isFinite(+paidAt) ? paidAt.toISOString() : undefined,
    } : {}),
  };
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : 'There was a problem with the order service.';
}

async function preparePhoto(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 20 * 1024 * 1024) {
    throw new Error('Choose a JPEG, PNG, or WebP photo under 20 MB.');
  }
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Unable to prepare the build photo.');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.88);
  } finally {
    image.close();
  }
}

function OrderActions({ order, busy, save, setError }: { order: BuildOrder; busy: boolean; save: SaveAction; setError: (value: string) => void }) {
  const [preparingPhoto, setPreparingPhoto] = useState(false);
  const pickup = order.request.fulfillment === 'pickup';
  const disabled = busy || preparingPhoto;

  async function uploadPhoto(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const file = values.get('photo');
    if (!(file instanceof File) || file.size === 0) return;
    setPreparingPhoto(true);
    setError('');
    try {
      const data = await preparePhoto(file);
      if (await save({ action: 'uploadPhoto', name: String(values.get('caption')), data })) form.reset();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setPreparingPhoto(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>, createAction: (form: FormData) => OrderAction) {
    event.preventDefault();
    if (!disabled) void save(createAction(new FormData(event.currentTarget)));
  }

  const phase = order.status === 'accepted' ? 'deposit' : order.status === 'ready' ? 'balance' : undefined;
  if (phase && checkoutIsActive(order.staffCheckout?.[phase])) return (
    <section className={sheetClass} aria-label="Payment in progress">
      <h2 className="text-xl font-semibold">Payment in progress</h2>
      <p className="mt-2 text-sm text-purple-100">Look up the transaction in the payment provider’s dashboard. Refresh the order here to see the latest confirmation before collecting another payment.</p>
    </section>
  );

  if (order.status === 'accepted') {
    const quoteCurrent = order.pricingVerified && Date.parse(order.quote?.payByAt ?? '') > Date.now();
    return (
    <section className={sheetClass} aria-label="Deposit payment">
      <h2 className="text-xl font-semibold">Deposit payment</h2>
      {quoteCurrent && order.quote && <CardSaleInstructions cents={order.quote.depositCents} deadline={formatQuoteDeadline(order.quote)} />}
      {quoteCurrent ? (
        <form className="mt-4 grid gap-3" onSubmit={event => submit(event, form => ({
          action: 'depositLink', url: String(form.get('url')),
          depositLinkExpiresOnTime: form.has('onTime'), previousDepositLinkVoided: form.has('retiredLink'),
        }))}>
          <OrderField label="Hosted deposit link"><input className={inputClass} name="url" type="url" required disabled={disabled} /></OrderField>
          <label className="flex items-start gap-2 text-sm text-purple-100">
            <input type="checkbox" name="onTime" required disabled={disabled} className="mt-1" />
            I verified the link charges the quoted deposit and expires by the quote deadline.
          </label>
          {order.depositLink && <label className="flex items-start gap-2 text-sm text-purple-100">
            <input type="checkbox" name="retiredLink" required disabled={disabled} className="mt-1" />
            The previous link is unpaid and expired or voided at the provider.
          </label>}
          <button className={`${secondaryButton} w-fit`} disabled={disabled}>Save deposit link</button>
        </form>
      ) : <p className="mt-2 text-sm text-purple-100">Verify any previous payment in your dashboard. For a new payment, publish a refreshed quote.</p>}
      {order.pricingVerified && order.depositLink && <form className="mt-4 grid gap-3 border-t border-purple-300/25 pt-4" onSubmit={event => submit(event, form => ({ action: 'confirmDeposit', ...confirmationDetails(form) }))}>
        <p className="text-sm text-purple-100">Confirm after checking the amount, order, and transaction time in the payment dashboard.</p>
        {isIpospaysLink(order.depositLink) && <CardConfirmationFields deposit disabled={disabled} />}
        <OrderField label="Processor receipt link (optional)"><input className={inputClass} type="url" name="receiptUrl" disabled={disabled} /></OrderField>
        <button type="submit" className={`${primaryButton} w-fit`} disabled={disabled}>Confirm deposit received</button>
      </form>}
    </section>
    );
  }

  if ((order.status === 'deposit_paid' || order.status === 'ready') && !order.pricingVerified && order.quote) {
    const feeFloor = minimumPaymentFeeReserveCents(order.quote.depositCents, order.quote.totalCents);
    return <form className={sheetClass} aria-label="Verify prior quote costs" onSubmit={event => submit(event, form => ({
      action: 'verifyQuoteCosts', costsVerified: true,
      partCosts: form.getAll('landedCost').map((value, index) => ({
        landedCostCents: Math.round(Number(value) * 100),
        costEvidence: String(form.get('partCostEvidence' + index) ?? '').trim(),
      })),
      costBudget: {
        shippingCostCents: pickup ? 0 : Math.round(Number(form.get('shippingCost')) * 100),
        otherCostCents: Math.round(Number(form.get('otherCost')) * 100),
        paymentFeeReserveCents: form.get('feeReserve') ? Math.round(Number(form.get('feeReserve')) * 100) : feeFloor,
      },
    }))}>
      <h2 className="text-xl font-semibold">Verify costs for the prior quote</h2>
      <p className="mt-2 text-sm text-purple-100">Record the parts and order costs before collecting the balance at the agreed price.</p>
      <fieldset disabled={disabled} className="mt-4 grid gap-3">
        {order.quote.parts.map((part, index) => (
          <div key={part.category + ':' + index} className="grid gap-2 sm:grid-cols-2">
            <OrderField label={part.model + ' landed cost ($)'}><input name="landedCost" className={inputClass} type="number" min="0.01" step="0.01" required /></OrderField>
            <OrderField label={part.model + ' purchase or stock reference'}><input name={'partCostEvidence' + index} className={inputClass} minLength={3} maxLength={160} required /></OrderField>
          </div>
        ))}
        {!pickup && <OrderField label="Protected shipping cost to shop ($)"><input name="shippingCost" className={inputClass} type="number" min="0.01" step="0.01" required /></OrderField>}
        <OrderField label="Labor, warranty and other costs ($)"><input name="otherCost" className={inputClass} type="number" min="0" step="0.01" required /></OrderField>
        <OrderField label="Payment fee reserve ($)"><input name="feeReserve" className={inputClass} type="number" min={feeFloor / 100} placeholder={(feeFloor / 100).toFixed(2)} step="0.01" /></OrderField>
        <label className="flex items-start gap-2 text-sm text-purple-100"><input type="checkbox" required className="mt-1" /> I verified the reserved parts, order costs, and fee reserve.</label>
        <button type="submit" className={`${primaryButton} w-fit`}>Verify costs</button>
      </fieldset>
    </form>;
  }

  if (order.status === 'deposit_paid') return (
    <section className={sheetClass} aria-label="Build photos and tests">
      <h2 className="text-xl font-semibold">Build photos and tests</h2>
      <p className="mt-2 text-sm text-purple-100">Record the stability tests and photos of the assembled PC. The customer sees them when you publish the finished build.</p>
      {order.photos && order.photos.length > 0 && <ul className="mt-3 list-inside list-disc break-words text-sm text-purple-100">{order.photos.map(photo => <li key={photo.id}>{photo.name}</li>)}</ul>}
      {(order.photos?.length ?? 0) < 6 && (
        <form className="mt-4 grid gap-3 border-b border-purple-300/25 pb-4" onSubmit={event => void uploadPhoto(event)}>
          <OrderField label="Photo file"><input className={inputClass} name="photo" type="file" accept="image/jpeg,image/png,image/webp" required disabled={disabled} /></OrderField>
          <OrderField label="Photo caption"><input className={inputClass} name="caption" placeholder="Front and side of the assembled PC" maxLength={100} required disabled={disabled} /></OrderField>
          <button className={`${secondaryButton} w-fit`} disabled={disabled}>{preparingPhoto ? 'Preparing photo…' : 'Add photo'}</button>
        </form>
      )}
      <form className="mt-4 grid gap-3" onSubmit={event => submit(event, form => ({
        action: 'ready', testSummary: String(form.get('testSummary')),
        pickupDetails: pickup ? String(form.get('pickupDetails')).trim() || undefined : undefined,
      }))}>
        <OrderField label="Test summary"><textarea name="testSummary" className={inputClass} rows={4} required maxLength={1500} disabled={disabled} /></OrderField>
        {pickup && <OrderField label="Pickup instructions"><textarea name="pickupDetails" className={inputClass} rows={2} maxLength={500} disabled={disabled} /></OrderField>}
        <button className={`${primaryButton} w-fit`} disabled={disabled || !order.photos?.length}>Publish photos and test results</button>
      </form>
    </section>
  );

  if (order.status === 'ready') return (
    <section aria-label="Balance payment" className={sheetClass}>
      <h2 className="text-xl font-semibold">Balance payment</h2>
      {order.quote && <CardSaleInstructions cents={order.quote.totalCents - order.quote.depositCents} />}
      <form className="mt-4 grid gap-3" onSubmit={event => submit(event, form => ({
        action: 'balanceLink', url: String(form.get('url')), previousBalanceLinkVoided: form.has('retiredLink'),
      }))}>
        <OrderField label="Hosted balance link"><input className={inputClass} type="url" name="url" required disabled={disabled} /></OrderField>
        {order.balanceLink && <label className="flex items-start gap-2 text-sm text-purple-100">
          <input type="checkbox" name="retiredLink" required disabled={disabled} className="mt-1" />
          The previous link is unpaid and expired or voided at the provider.
        </label>}
        <button className={`${secondaryButton} w-fit`} disabled={disabled}>Save balance link</button>
      </form>
      {(pickup || order.balanceLink) && (
        <form className="mt-4 grid gap-3 border-t border-purple-300/25 pt-4" onSubmit={event => submit(event, form => ({ action: 'confirmBalance', ...confirmationDetails(form) }))}>
          {isIpospaysLink(order.balanceLink) && <CardConfirmationFields disabled={disabled} />}
          <OrderField label="Processor receipt link (optional)"><input className={inputClass} type="url" name="receiptUrl" disabled={disabled} /></OrderField>
          <button type="submit" className={`${primaryButton} w-fit`} disabled={disabled}>Confirm balance received</button>
        </form>
      )}
    </section>
  );

  if (order.status === 'paid') return (
    <form className={sheetClass} aria-label="Record fulfillment" onSubmit={event => submit(event, form => pickup ?
      { action: 'complete', pickupDetails: String(form.get('value')) } : { action: 'complete', tracking: String(form.get('value')) })}>
      <h2 className="text-xl font-semibold">Record fulfillment</h2>
      <p className="mt-2 text-sm text-purple-100">{pickup ? 'Record the completed pickup after the handoff.' : 'Record the carrier and tracking number once the shipment is handed to the carrier.'}</p>
      <div className="mt-4 grid gap-3">
        <OrderField label={pickup ? 'Pickup confirmation' : 'Carrier and tracking number'}><input className={inputClass} name="value" maxLength={pickup ? 500 : 160} required disabled={disabled} /></OrderField>
        <button className={`${primaryButton} w-fit`} disabled={disabled}>{pickup ? 'Mark picked up' : 'Mark shipped'}</button>
      </div>
    </form>
  );

  return null;
}

function StaffOrder({ order, orderLink, busy, save, setError }: {
  order: BuildOrder; orderLink: string; busy: boolean; save: SaveAction; setError: (value: string) => void;
}) {
  const request = order.request;
  const [copied, setCopied] = useState(false);
  const editableQuote = ['requested', 'quoted'].includes(order.status);
  const activeCheckout = checkoutIsActive(order.staffCheckout?.deposit) || checkoutIsActive(order.staffCheckout?.balance);
  const recipient = encodeURIComponent(request.email).replace('%40', '@');
  const subject = encodeURIComponent('Update on your Upgrade Gaming PCs build');
  const body = encodeURIComponent(`Hi ${request.name},\n\nHere is your private link to view the latest update on your custom PC order.\n\n${orderLink}\n\nUpgrade Gaming PCs`);
  return (
    <div className="grid min-w-0 content-start gap-5">
      <section className={sheetClass} aria-label="Customer request">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0"><h2 className="break-words text-xl font-semibold">{request.name}</h2><p className="break-all text-sm text-purple-100">{request.email}</p></div>
          <span className="rounded-full border border-purple-300/30 bg-purple-900/50 px-3 py-1 text-xs font-semibold text-purple-100">{statusLabels[order.status]}</span>
        </div>
        <p className="mt-3 text-sm text-purple-100">{request.fulfillment === 'pickup' ? 'Showroom pickup' : `Shipping · ${request.country} ${request.postalCode}`}. {request.allowTestedParts ? 'Open to tested parts.' : 'New parts requested.'}</p>
        {request.parts.length > 0 && <ul className="mt-3 space-y-1 text-sm text-purple-100">{request.parts.map(part => <li key={part.category} className="break-words">{categoryLabel(part.category)} · {part.model}{part.specialOrder ? ' (verify exact part)' : ''}</li>)}</ul>}
        {request.notes && <p className="mt-3 whitespace-pre-wrap break-words text-sm text-purple-100">{request.notes}</p>}
        {orderLink && <div className="mt-4 grid gap-3 border-t border-purple-300/25 pt-4">
          <OrderField label={order.accountLinked ? 'Customer sign-in link' : 'Private customer link'}><input className={inputClass} value={orderLink} readOnly onFocus={event => event.target.select()} /></OrderField>
          {!order.accountLinked && order.guestLinkExpiresAt && <p className="text-sm text-purple-100">Guest link expires {formatDate(order.guestLinkExpiresAt)}.</p>}
          <div className="flex flex-wrap items-center gap-2">
            <a className={secondaryButton} href={`mailto:${recipient}?subject=${subject}&body=${body}`}>Draft update email <ArrowUpRight className="h-4 w-4" aria-hidden="true" /></a>
            <button type="button" className={secondaryButton} onClick={() => void navigator.clipboard.writeText(orderLink).then(() => setCopied(true)).catch(() => setCopied(false))}>Copy customer link</button>
            {copied && <span role="status" className="text-sm text-purple-100">Link copied.</span>}
          </div>
        </div>}
        {!order.accountLinked && <div className="mt-4 border-t border-purple-300/25 pt-4">
          <p className="mb-2 text-sm text-purple-100">Renew a guest link if it expired or was shared accidentally. Renewal revokes the previous link.</p>
          <button type="button" className={secondaryButton} disabled={busy} onClick={() => { setCopied(false); void save({ action: 'renewGuestLink' }); }}>Renew guest link</button>
        </div>}
      </section>
      {editableQuote && <QuoteEditor key={order.quote?.version ?? 'draft'} order={order} busy={busy} onSave={action => void save(action)} />}
      {order.status === 'accepted' && !activeCheckout && !order.depositPaidAt && (
        <details className="rounded-xl border border-purple-200/25 p-3">
          <summary className="mb-3 cursor-pointer font-semibold">Replace unpaid quote</summary>
          <p className="mb-3 text-sm text-purple-100">A refreshed price requires the customer’s approval again. Confirm any previous invoice is unpaid and expired or voided before publishing.</p>
          <QuoteEditor key={order.quote?.version ?? 'draft'} order={order} busy={busy} onSave={action => void save(action)} />
        </details>
      )}
      {order.staffCheckout && <CheckoutPayments payments={order.staffCheckout} />}
      {order.staffCardPayments && (
        <section aria-label="iPOSpays card payments" className={sheetClass}>
          <h2 className="text-xl font-semibold">iPOSpays card payments</h2>
          <dl className="mt-3 space-y-3 text-sm text-purple-100">
            {(['deposit', 'balance'] as const).map(phase => {
              const payment = order.staffCardPayments?.[phase];
              return payment && <div key={phase}>
                <dt className="font-semibold text-white">{phase === 'deposit' ? 'Deposit' : 'Balance'}</dt>
                <dd>{formatMoney(payment.amountCents)} · <code className="break-all">{payment.processorReference}</code></dd>
              </div>;
            })}
          </dl>
        </section>
      )}
      <OrderActions key={order.status} order={order} busy={busy} save={save} setError={setError} />
      {order.quote && <QuoteSummary quote={order.quote} fulfillment={request.fulfillment} />}
      {(order.status === 'completed' || order.pickupDetails) && <FulfillmentDetails order={order} />}
      {order.closedReason && <p className={`${sheetClass} whitespace-pre-wrap break-words text-sm text-purple-100`}>{order.closedReason}</p>}
      {!activeCheckout && !['completed', 'closed'].includes(order.status) && (
        <details className={sheetClass}>
          <summary className="cursor-pointer font-semibold">Close order</summary>
          <p className="mt-2 text-sm text-purple-100">Handle any required refunds with the payment provider. The reason below is visible to the customer.</p>
          <form className="mt-3 grid gap-3" onSubmit={event => {
            event.preventDefault();
            void save({ action: 'close', reason: String(new FormData(event.currentTarget).get('reason')) });
          }}>
            <OrderField label="Reason for closing"><textarea className={inputClass} name="reason" maxLength={500} rows={3} required disabled={busy} /></OrderField>
            <button className={`${secondaryButton} w-fit`} disabled={busy}>Close this order</button>
          </form>
        </details>
      )}
    </div>
  );
}

const CustomBuildManagePage = () => {
  const auth = useAuth();
  const [keyInput, setKeyInput] = useState('');
  const [adminKey, setAdminKey] = useState('');
  const [managedSession, setManagedSession] = useState(false);
  const [checkingStaff, setCheckingStaff] = useState(true);
  const [localDemo, setLocalDemo] = useState(false);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [active, setActive] = useState<BuildOrder>();
  const [orderLink, setOrderLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const signedIn = managedSession || Boolean(adminKey);

  useEffect(() => {
    const controller = new AbortController();
    setLocalDemo(['127.0.0.1', 'localhost'].includes(window.location.hostname));
    const openStaffSession = async () => {
      try {
        const profile = await getAccount(controller.signal);
        if (!profile.customer?.staff || controller.signal.aborted) return;
        const result = await getOrders();
        if (controller.signal.aborted) return;
        setManagedSession(true);
        setOrders(result.orders);
      } catch (cause) {
        if (!controller.signal.aborted) setError(errorText(cause));
      } finally {
        if (!controller.signal.aborted) setCheckingStaff(false);
      }
    };
    void openStaffSession();
    return () => controller.abort();
  }, []);

  async function loadQueue(key?: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await getOrders(key);
      setOrders(result.orders);
      if (key) setAdminKey(key);
      setKeyInput('');
      if (active) await loadOrder(key, active.id);
    } catch (cause) {
      setManagedSession(false);
      setAdminKey('');
      setActive(undefined);
      setOrders([]);
      setOrderLink('');
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  async function loadOrder(key: string | undefined, id: string) {
    const result = await getOrder(id, key);
    setActive(result.order);
    const customerPath = result.order.accountLinked ? `/custom-build/order?id=${id}` : result.accessToken ? privateOrderPath(id, result.accessToken) : '';
    setOrderLink(customerPath ? `${window.location.origin}${customerPath}` : '');
  }

  async function selectOrder(id: string) {
    if (busy) return;
    setError('');
    setMessage('');
    setBusy(true);
    try {
      await loadOrder(adminKey || undefined, id);
    } catch (cause) {
      setActive(undefined);
      setOrderLink('');
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  const save: SaveAction = async action => {
    if (!active || busy) return false;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { order, accessToken } = await updateOrder(active.id, adminKey || undefined, action);
      setActive(order);
      if (accessToken) setOrderLink(`${window.location.origin}${privateOrderPath(order.id, accessToken)}`);
      setOrders(previous => previous.map(item => item.id === order.id ? { ...item, status: order.status, updatedAt: order.updatedAt } : item));
      setMessage(action.action === 'quote' ? 'Quote published. Share the updated order with the customer.' :
        action.action === 'renewGuestLink' ? 'Guest link renewed. The previous link has been revoked.' : 'Order updated.');
      return true;
    } catch (cause) {
      setError(errorText(cause));
      return false;
    } finally {
      setBusy(false);
    }
  };

  async function signOut() {
    setBusy(true);
    try {
      if (managedSession) await auth.signOut();
      setManagedSession(false);
      setAdminKey('');
      setOrders([]);
      setActive(undefined);
      setOrderLink('');
      setError('');
      setMessage('You’re signed out.');
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-28 sm:px-6 sm:pt-32">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div><p className="mb-2 flex items-center gap-2 text-sm text-purple-200"><LockKeyhole className="h-4 w-4" aria-hidden="true" /> Staff access</p><h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Manage custom PC orders</h1></div>
        {signedIn && <div className="flex gap-2">
          <button type="button" className={secondaryButton} disabled={busy} onClick={() => void loadQueue(adminKey || undefined)}><RefreshCw className="h-4 w-4" aria-hidden="true" /> Refresh</button>
          <button type="button" className={secondaryButton} disabled={busy} onClick={() => void signOut()}>Sign out</button>
        </div>}
      </div>
      {error && <p className="mb-4 rounded-xl border border-rose-300/45 bg-rose-950/60 p-3 text-rose-100" role="alert">{error}</p>}
      {message && <p className="mb-4 rounded-xl border border-purple-300/35 bg-purple-900/55 p-3 text-purple-100" role="status">{message}</p>}
      {checkingStaff && <p className="text-sm text-purple-100" role="status">Checking staff access…</p>}
      {!checkingStaff && !signedIn && (localDemo ? (
        <form className={`${sheetClass} max-w-md`} onSubmit={event => { event.preventDefault(); void loadQueue(keyInput.trim()); }}>
          <p className="mb-3 text-sm text-purple-100">Local preview staff access</p>
          <OrderField label="Staff access key"><input className={inputClass} type="password" autoComplete="current-password" value={keyInput} onChange={event => setKeyInput(event.target.value)} required /></OrderField>
          <button disabled={busy} className={`${primaryButton} mt-4`}>{busy ? 'Opening orders…' : 'Open order queue'}</button>
        </form>
      ) : (
        <section className={`${sheetClass} max-w-md`}><h2 className="text-xl font-semibold">Staff sign-in required</h2><p className="mt-2 text-sm text-purple-100">Use your authorized Google account, then return to the order queue.</p><ActionLink to="/account" className="mt-4">Open account sign-in</ActionLink></section>
      ))}
      {signedIn && (
        <div className="grid items-start gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
          <section className={sheetClass} aria-label="Order queue">
            <h2 className="text-xl font-semibold">Order queue</h2>
            {orders.length === 0 && <p className="mt-3 text-sm text-purple-100">No build requests yet.</p>}
            <ul className="mt-3 grid gap-2">
              {orders.map(order => <li key={order.id}><button type="button" disabled={busy} aria-pressed={active?.id === order.id} onClick={() => void selectOrder(order.id)} className={`w-full rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${active?.id === order.id ? 'border-purple-300/65 bg-purple-800/60' : 'border-purple-300/20 bg-purple-950/70 hover:bg-purple-900/60'}`}>
                <span className="block break-words font-semibold text-white">{order.name}</span><span className="mt-1 block text-xs text-purple-100">{statusLabels[order.status]} · {formatDate(order.createdAt)}</span>
              </button></li>)}
            </ul>
          </section>
          {active ? <StaffOrder key={active.id} order={active} orderLink={orderLink} busy={busy} save={save} setError={setError} /> :
            <p className={`${sheetClass} text-sm text-purple-100`}>Select a request to verify parts, issue a quote, or update fulfillment.</p>}
        </div>
      )}
    </div>
  );
};

export default CustomBuildManagePage;
