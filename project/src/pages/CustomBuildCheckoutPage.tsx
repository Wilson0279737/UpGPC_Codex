import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { CreditCard, ExternalLink, LockKeyhole } from 'lucide-react';
import ActionLink from '../components/ui/ActionLink';
import { buttonBaseClass, buttonSizeClasses, buttonToneClasses } from '../components/ui/siteStyles';
import { privateOrderPath } from '../custom-build/api';
import { formatMoney } from '../custom-build/catalog';
import { checkoutAccess, checkoutRequest, type CheckoutAttempt, type CheckoutInfo, type CheckoutMethod, type CheckoutStatus } from '../custom-build/checkout';
import { sheetClass } from '../custom-build/orderStyles';
import { VenmoCheckout } from '../custom-build/VenmoCheckout';

const button = `${buttonBaseClass} ${buttonSizeClasses.md} ${buttonToneClasses.primary} disabled:opacity-50`;
const secondary = `${buttonBaseClass} ${buttonSizeClasses.sm} ${buttonToneClasses.secondary} disabled:opacity-50`;
const labels: Record<CheckoutMethod, string> = {
  'card-wallet': 'Card, Apple Pay or Google Pay', 'cash-app': 'Cash App Pay', paypal: 'PayPal', venmo: 'Venmo',
};

const statusText: Record<CheckoutStatus, string> = {
  pending: 'The provider hasn’t confirmed payment yet. If you already paid, give it a moment and check again.',
  paid: 'Payment confirmed. Your order has been updated.',
  retry: 'The prior checkout ended without payment. You can choose a payment method again.',
  unavailable: 'This payment session is unavailable. Open your order for the latest status.',
};

function errorText(cause: unknown) { return cause instanceof Error ? cause.message : 'Checkout is temporarily unavailable.'; }

export default function CustomBuildCheckoutPage() {
  const { search, hash } = useLocation();
  const access = useMemo(() => checkoutAccess(hash, search), [hash, search]);
  const [checkout, setCheckout] = useState<CheckoutInfo>();
  const [returning, setReturning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState<CheckoutStatus>();
  const [clock, setClock] = useState(Date.now);
  const deadline = Date.parse(checkout?.payByAt ?? '');
  const returnState = useRef('');
  const returnStarted = useRef(false);
  const paymentLock = useRef(false);
  const currentAttempt = useRef<CheckoutAttempt | null>();

  useEffect(() => {
    const currentSearch = new URLSearchParams(window.location.search);
    const candidate = currentSearch.get('state') ?? '';
    const result = currentSearch.get('result');
    if (['complete', 'cancel'].includes(result ?? '') && /^[a-f\d]{24}\.[a-f\d-]{36}\.[a-zA-Z0-9_-]{43}$/.test(candidate)) {
      returnState.current = candidate;
      window.history.replaceState(window.history.state, '', window.location.pathname);
      setReturning(true);
      setLoading(false);
      if (result === 'cancel') setNotice('You left the payment page. Return to your order to resume checkout or check the payment.');
      if (result === 'complete' && !returnStarted.current) {
        returnStarted.current = true;
        void checkoutRequest<{ status: CheckoutStatus }>(undefined, { action: 'return', state: candidate })
          .then(result => setStatus(result.status), cause => setError(errorText(cause)));
      }
      return;
    }
    if (returnState.current) return;
    if (!access) { setLoading(false); return; }
    const controller = new AbortController();
    void checkoutRequest<CheckoutInfo>(access, undefined, controller.signal).then(info => {
      if (controller.signal.aborted) return;
      setCheckout(info);
      currentAttempt.current = info.attempt;
    }, cause => { if (!controller.signal.aborted) setError(errorText(cause)); }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [access]);

  useEffect(() => {
    if (!Number.isFinite(deadline)) return;
    setClock(Date.now());
    const timer = window.setTimeout(() => setClock(Date.now()), Math.max(0, deadline - Date.now()));
    return () => window.clearTimeout(timer);
  }, [deadline]);

  async function start(method: CheckoutMethod) {
    if (!access || paymentLock.current) throw new Error('Wait for checkout to finish loading.');
    paymentLock.current = true;
    setBusy(true);
    setError('');
    setStatus(undefined);
    try {
      const info = await checkoutRequest<CheckoutInfo>(access, { action: 'start', method });
      setCheckout(info);
      currentAttempt.current = info.attempt;
      if (!info.attempt?.reference) throw new Error('The payment provider could not open your checkout. Please refresh and try again.');
      return info.attempt.reference;
    } catch (cause) {
      setError(errorText(cause));
      // A creation request may have reserved the checkout even if the gateway timed out.
      try {
        const current = await checkoutRequest<CheckoutInfo>(access);
        setCheckout(current);
        currentAttempt.current = current.attempt;
      } catch { /* Keep the original error. */ }
      throw cause;
    } finally {
      paymentLock.current = false;
      setBusy(false);
    }
  }

  async function verify(reference?: string, close = false) {
    if (paymentLock.current) return;
    paymentLock.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const attempt = currentAttempt.current;
      if (!returnState.current && (!access || !attempt)) return;
      const result = await (returnState.current ?
        checkoutRequest<{ status: CheckoutStatus }>(undefined, { action: 'return', state: returnState.current }) :
        checkoutRequest<{ status: CheckoutStatus }>(access!, { action: close ? 'close' : 'verify', attemptId: attempt!.id, reference }));
      setStatus(result.status);
      if (result.status === 'retry' && access) {
        const refreshed = await checkoutRequest<CheckoutInfo>(access);
        setCheckout(refreshed);
        currentAttempt.current = refreshed.attempt;
      }
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      paymentLock.current = false;
      setBusy(false);
    }
  }

  const backToOrder = access?.token ? privateOrderPath(access.id, access.token) : access ? `/custom-build/order?id=${access.id}` : '/account/orders';
  const attempt = checkout?.attempt;
  const pricingExpired = checkout?.pricingExpired || (Number.isFinite(deadline) && deadline <= Math.max(clock, Date.now()));

  return (
    <main id="main-content" className="mx-auto max-w-3xl px-4 pb-16 pt-10 sm:px-6 sm:pt-16">
      <p className="mb-2 flex items-center gap-2 text-sm text-purple-100"><LockKeyhole className="h-4 w-4" aria-hidden="true" /> Upgrade Gaming PCs</p>
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Secure checkout</h1>
      {loading && <p className="mt-4 text-purple-100" role="status">Opening checkout…</p>}
      {error && <p className="mt-4 rounded-xl border border-rose-300/45 bg-rose-950/60 p-3 text-rose-100" role="alert">{error}</p>}
      {(status || notice) && <p className="mt-4 rounded-xl border border-purple-300/35 bg-purple-900/60 p-3 text-purple-100" role="status">{status ? statusText[status] : notice}</p>}
      {returning && (
        <section className={`${sheetClass} mt-4`}>
          <h2 className="text-xl font-semibold">Your payment status</h2>
          <p className="mt-2 text-purple-100">Return to the tab with your order to see the updated bill and next steps.</p>
          {status !== 'paid' && <button type="button" className={`${secondary} mt-4`} onClick={() => void verify()} disabled={busy}>{busy ? 'Checking…' : 'Verify payment'}</button>}
        </section>
      )}
      {checkout?.phase && status !== 'paid' && (
        <section className={`${sheetClass} mt-5`} aria-label="Payment options">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-purple-300/20 pb-4">
            <div><h2 className="text-xl font-semibold">{checkout.phase === 'deposit' ? 'Build deposit' : 'Remaining balance'}</h2><p className="mt-1 text-sm text-purple-100">Amount from your accepted quote</p></div>
            <p className="text-2xl font-bold">{formatMoney(checkout.amountCents ?? 0)} <span className="text-sm text-purple-100">USD</span></p>
          </div>
          {checkout.test && <p className="mt-3 text-sm font-semibold text-purple-100">Sandbox checkout</p>}
          {pricingExpired && <p className="mt-3 text-sm text-purple-100" role="status">Your quote needs a price update. If you already paid, verify the payment below.</p>}
          <div className="mt-4 grid gap-3">
            {!pricingExpired && checkout.methods.map(method => method.id === 'venmo' ? method.venmoClient && (
              <VenmoCheckout key={method.id} {...method.venmoClient} disabled={busy}
                reference={attempt?.method === 'venmo' ? attempt.reference : undefined}
                start={() => start('venmo')} approve={reference => verify(reference)} />
            ) : (
              <div key={method.id}>
                {attempt?.url && attempt.method === method.id ? (
                  <ActionLink size="md" href={attempt.url} external className="w-full justify-start sm:w-auto">Open {labels[method.id]} checkout <ExternalLink className="h-4 w-4" aria-hidden="true" /></ActionLink>
                ) : <button type="button" className={`${button} w-full justify-start sm:w-auto`} onClick={() => void start(method.id).catch(() => undefined)} disabled={busy}><CreditCard className="h-5 w-5" aria-hidden="true" /> {labels[method.id]}</button>}
              </div>
            ))}
            {!pricingExpired && checkout.methods.length === 0 && <p className="text-sm text-purple-100">Contact the shop to arrange payment for this order.</p>}
          </div>
          {attempt && (attempt.reference || pricingExpired) && <div className="mt-4 border-t border-purple-300/20 pt-4">
            {attempt.url && !pricingExpired && <p className="text-sm text-purple-100">The payment page opens in a new tab. Keep this page open to check your payment.</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={secondary} disabled={busy} onClick={() => void verify()}>{busy ? 'Checking…' : 'Verify payment'}</button>
              {attempt.canCancel && <button type="button" className={secondary} disabled={busy} onClick={() => void verify(undefined, true)}>{pricingExpired ? 'Close checkout' : 'Close checkout and switch method'}</button>}
            </div>
          </div>}
        </section>
      )}
      {!loading && !returning && !checkout?.phase && !error && <p className="mt-4 text-purple-100">Open checkout from an accepted order with a payment due.</p>}
      <ActionLink href={backToOrder} variant="secondary" className="mt-5">{access ? 'Back to order' : 'My orders'}</ActionLink>
    </main>
  );
}
