import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Camera, CheckCircle2, ClipboardList, RefreshCw } from 'lucide-react';
import ActionLink from '../components/ui/ActionLink';
import { buttonBaseClass, buttonSizeClasses, buttonToneClasses } from '../components/ui/siteStyles';
import { getOrder, getPhoto, privateOrderPath, splitOrderLink, statusLabels, updateOrder, type BuildOrder, type BuildPhoto } from '../custom-build/api';
import { BuildTerms, FulfillmentDetails, QuoteSummary } from '../custom-build/OrderSummary';
import { OrderStatement, PaymentRecord } from '../custom-build/OrderBilling';
import { sheetClass } from '../custom-build/orderStyles';
import { formatMoney } from '../custom-build/catalog';
import { isIpospaysLink } from '../custom-build/iposPayments';
import { checkoutPath } from '../custom-build/checkout';
import terms from '../../shared/custom-build-terms.json';

const primaryButton = `${buttonBaseClass} ${buttonSizeClasses.md} ${buttonToneClasses.primary} disabled:opacity-50`;
const secondaryButton = `${buttonBaseClass} ${buttonSizeClasses.sm} ${buttonToneClasses.secondary} disabled:opacity-50`;

function PrivatePhoto({ orderId, token, photo }: { orderId: string; token?: string; photo: BuildPhoto }) {
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | undefined;
    getPhoto(orderId, photo.id, token, controller.signal).then(blob => {
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setSrc(objectUrl);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [orderId, photo.id, token]);

  return (
    <figure className="overflow-hidden rounded-xl border border-purple-300/25 bg-purple-950/50">
      {src ? <img src={src} alt={photo.name} className="aspect-[4/3] w-full object-contain" /> :
        <p className="grid aspect-[4/3] place-items-center p-4 text-center text-sm text-purple-100">{failed ? 'Photo could not load. Try refreshing this page.' : 'Loading build photo…'}</p>}
      <figcaption className="break-words px-3 py-2 text-xs text-purple-100">{photo.name}</figcaption>
    </figure>
  );
}

const nextSteps: Partial<Record<BuildOrder['status'], string>> = {
  requested: 'The shop will check your parts, pricing, and lead time. You can review your quote here when it’s ready.',
  accepted: 'Your quote is accepted. Your deposit is credited toward the total and lets the shop start sourcing the agreed parts.',
  deposit_paid: 'Your deposit is confirmed. We’ll post photos of your PC and the test summary here before the balance is due.',
  paid: 'We’ve confirmed your balance payment. Check this page for your tracking or pickup details.',
  completed: 'Your order has been fulfilled. Contact the shop if you need help with your new PC.',
};

function orderAccess(hash: string, search: string) {
  const guestLink = splitOrderLink(hash);
  if (guestLink) return guestLink;
  const id = new URLSearchParams(search).get('id');
  return id && /^[a-f0-9]{24}$/.test(id) ? { id, token: undefined } : null;
}

const CustomBuildOrderPage = () => {
  const { hash, search } = useLocation();
  const [order, setOrder] = useState<BuildOrder>();
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState('');
  const [acceptedVersion, setAcceptedVersion] = useState('');
  const [saving, setSaving] = useState(false);
  const [clock, setClock] = useState(Date.now);
  const deadline = Date.parse(order?.quote?.payByAt ?? '');

  const refresh = useCallback(async (signal?: AbortSignal) => {
    const access = orderAccess(hash, search);
    if (!access) {
      setOrder(undefined);
      setChecking(false);
      setError('Open your private order link or choose an order from your account.');
      return;
    }
    setChecking(true);
    setError('');
    try {
      const result = await getOrder(access.id, access.token, signal);
      if (!signal?.aborted) setOrder(result.order);
    } catch (cause) {
      if (!signal?.aborted) {
        setOrder(undefined);
        setError(cause instanceof Error ? cause.message : 'Unable to load this order.');
      }
    } finally {
      if (!signal?.aborted) setChecking(false);
    }
  }, [hash, search]);

  useEffect(() => {
    const controller = new AbortController();
    setOrder(undefined);
    setAcceptedVersion('');
    void refresh(controller.signal);
    const restore = (event: PageTransitionEvent) => { if (event.persisted) { setOrder(undefined); void refresh(controller.signal); } };
    window.addEventListener('pageshow', restore);
    return () => { controller.abort(); window.removeEventListener('pageshow', restore); };
  }, [refresh]);

  useEffect(() => {
    if (!Number.isFinite(deadline)) return;
    setClock(Date.now());
    const timer = window.setTimeout(() => setClock(Date.now()), Math.max(0, deadline - Date.now()));
    return () => window.clearTimeout(timer);
  }, [deadline]);

  async function acceptQuote() {
    const access = orderAccess(hash, search);
    if (!access || !order?.quote || acceptedVersion !== order.quote.version || saving) return;
    setSaving(true);
    setError('');
    try {
      const result = await updateOrder(access.id, access.token, {
        action: 'accept', termsAccepted: true, quoteVersion: order.quote.version, termsVersion: terms.version,
      });
      setOrder(result.order);
      setAcceptedVersion('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to accept the quote.');
    } finally {
      setSaving(false);
    }
  }

  const access = orderAccess(hash, search);
  const quote = order?.quote;
  const priceIsCurrent = order?.pricingVerified === true && Number.isFinite(deadline) && deadline > Math.max(clock, Date.now());
  const expired = order?.status === 'quoted' && quote && (quote.termsVersion !== terms.version || !priceIsCurrent);
  const photos = order && ['ready', 'paid', 'completed'].includes(order.status) ? order.photos : undefined;
  const showStatement = new URLSearchParams(search).get('view') === 'statement';
  const orderPath = access?.token ? privateOrderPath(access.id, access.token) : `/custom-build/order?id=${access?.id ?? ''}`;
  const statementPath = access?.token ? `/custom-build/order?view=statement${hash}` : `${orderPath}&view=statement`;

  if (order && showStatement) return <OrderStatement order={order} orderPath={orderPath} guest={Boolean(access?.token)} />;

  return (
    <div className="mx-auto max-w-5xl px-4 pb-16 pt-28 sm:px-6 sm:pt-32">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 flex items-center gap-2 text-sm font-medium text-purple-200"><ClipboardList className="h-4 w-4" aria-hidden="true" /> Upgrade Gaming PCs</p>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Your custom PC order</h1>
          {order && <p className="mt-2 break-all text-sm text-purple-200">Order {order.id}</p>}
        </div>
        {order && <div className="flex flex-wrap gap-2">
          {quote && <Link to={statementPath} className={secondaryButton}>{order.acceptedAt ? 'View bill' : 'View quote'}</Link>}
          <button type="button" className={secondaryButton} disabled={checking || saving} onClick={() => void refresh()}><RefreshCw className="h-4 w-4" aria-hidden="true" /> Refresh status</button>
        </div>}
      </div>
      {checking && <p className="mb-4 text-sm text-purple-100" role="status">Checking order status…</p>}
      {error && <p className="mb-4 rounded-xl border border-rose-300/45 bg-rose-950/60 p-3 text-rose-100" role="alert">{error}</p>}
      {!order && !checking && <div className="flex flex-wrap gap-2"><ActionLink to="/account/orders" variant="secondary">My orders</ActionLink><ActionLink to="/contact" variant="secondary">Contact the shop</ActionLink></div>}
      {order && (
        <div className="grid items-start gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="grid min-w-0 gap-5">
            <section className={sheetClass} aria-label="Order status">
              <h2 className="flex items-center gap-2 text-xl font-semibold"><CheckCircle2 className="h-5 w-5 text-purple-300" aria-hidden="true" /> {statusLabels[order.status]}</h2>
              {nextSteps[order.status] && <p className="mt-2 text-sm leading-relaxed text-purple-100">{nextSteps[order.status]}</p>}
              {order.status === 'accepted' && quote && priceIsCurrent && (order.depositLink ?
                <>
                  <ActionLink href={order.depositLink} external className="mt-4">
                    Pay {formatMoney(quote.depositCents)} deposit{isIpospaysLink(order.depositLink) ? ' by card' : ''}
                  </ActionLink>
                  {isIpospaysLink(order.depositLink) && <p className="mt-2 text-sm text-purple-100">Credit and debit card checkout opens in a new tab on iPOSpays.</p>}
                </> :
                order.managedCheckout && access ? <ActionLink href={checkoutPath(access.id, access.token)} className="mt-4">Pay {formatMoney(quote.depositCents)} deposit</ActionLink> :
                  <p className="mt-2 text-sm text-purple-100">The shop is preparing your secure deposit link. It will appear here.</p>)}
              {order.status === 'accepted' && !priceIsCurrent && (
                <>
                  <p className="mt-2 text-sm text-purple-100">This quote needs a price update. Contact the shop before making a new payment.</p>
                  {order.managedCheckout && access && <ActionLink href={checkoutPath(access.id, access.token)} variant="secondary" className="mt-3">Check an existing payment</ActionLink>}
                </>
              )}
              {order.status === 'ready' && quote && (
                <>
                  <p className="mt-2 text-sm text-purple-100">Review your build photos and test summary below. Your balance is {formatMoney(quote.totalCents - quote.depositCents)}.</p>
                  {order.pricingVerified && !order.balanceLink && !order.managedCheckout && order.request.fulfillment === 'pickup' && <p className="mt-2 text-sm text-purple-100">You can pay the balance when you pick up your PC.</p>}
                  {order.pricingVerified && !order.balanceLink && order.request.fulfillment === 'shipping' && <p className="mt-2 text-sm text-purple-100">The shop will post your payment link here before shipping.</p>}
                  {!order.pricingVerified && <p className="mt-2 text-sm text-purple-100">The shop is verifying costs before collecting your balance.</p>}
                </>
              )}
              {order.closedReason && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-purple-100">{order.closedReason}</p>}
            </section>
            {photos && photos.length > 0 && access && (
              <section className={sheetClass} aria-label="Photos and test results">
                <h2 className="flex items-center gap-2 text-xl font-semibold"><Camera className="h-5 w-5 text-purple-300" aria-hidden="true" /> Your finished build</h2>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {photos.map(photo => <PrivatePhoto key={`${order.id}.${photo.id}`} orderId={order.id} token={access.token} photo={photo} />)}
                </div>
                {order.testSummary && <div className="mt-4"><h3 className="font-semibold">Test summary</h3><p className="mt-1 whitespace-pre-wrap break-words text-sm text-purple-100">{order.testSummary}</p></div>}
                {order.status === 'ready' && order.pricingVerified && order.balanceLink && (
                  <>
                    <ActionLink href={order.balanceLink} external className="mt-4">
                      Pay remaining balance{isIpospaysLink(order.balanceLink) ? ' by card' : ''}
                    </ActionLink>
                    {isIpospaysLink(order.balanceLink) && <p className="mt-2 text-sm text-purple-100">Credit and debit card checkout opens in a new tab on iPOSpays.</p>}
                  </>
                )}
                {order.status === 'ready' && order.pricingVerified && !order.balanceLink && order.managedCheckout && <ActionLink href={checkoutPath(access.id, access.token)} className="mt-4">Pay remaining balance</ActionLink>}
              </section>
            )}
            {quote && <QuoteSummary quote={quote} fulfillment={order.request.fulfillment} />}
            {(order.depositPaidAt || order.balancePaidAt) && <PaymentRecord order={order} />}
          </div>
          <div className="grid min-w-0 gap-5">
            <FulfillmentDetails order={order} />
            <BuildTerms open={order.status === 'quoted' && !expired} sections={order.acceptedTerms ?? order.quote?.termsSections} />
            {access?.token && <ActionLink to={`/account/orders${hash}`} variant="secondary">Save to My orders</ActionLink>}
            {order.status === 'quoted' && quote && (expired ? (
              <section className={sheetClass}><p className="text-sm text-purple-100">This quote needs an update. Contact the shop for current pricing, availability, and terms.</p><ActionLink to="/contact" variant="secondary" className="mt-3">Contact the shop</ActionLink></section>
            ) : (
              <section className={sheetClass} aria-label="Accept quote">
                <label className="flex items-start gap-3 text-sm leading-relaxed text-purple-100">
                  <input type="checkbox" checked={acceptedVersion === quote.version} onChange={event => setAcceptedVersion(event.target.checked ? quote.version : '')} className="mt-0.5 h-5 w-5 shrink-0 accent-purple-500" />
                  I accept the itemized quote, the deposit and balance amounts, the date shown, and the custom order terms and limited warranty.
                </label>
                <button type="button" className={`${primaryButton} mt-4 w-full`} onClick={() => void acceptQuote()} disabled={acceptedVersion !== quote.version || saving}>{saving ? 'Accepting quote…' : 'Accept quote'}</button>
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default CustomBuildOrderPage;
