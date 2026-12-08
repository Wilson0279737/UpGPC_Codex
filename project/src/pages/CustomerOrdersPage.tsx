import { type FormEvent, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import ActionLink from '../components/ui/ActionLink';
import { buttonBaseClass, buttonSizeClasses, buttonToneClasses } from '../components/ui/siteStyles';
import { formatDate, splitOrderLink, statusLabels } from '../custom-build/api';
import { formatMoney } from '../custom-build/catalog';
import { claimOrder, getAccount, type AccountState } from '../custom-build/customerAccount';
import { inputClass, sheetClass } from '../custom-build/orderStyles';

const saveButton = `${buttonBaseClass} ${buttonSizeClasses.sm} ${buttonToneClasses.primary} disabled:opacity-50`;

function parsePrivateLink(value: string) {
  try {
    const url = new URL(value.trim(), location.origin);
    return url.origin === location.origin && url.pathname.replace(/\/$/, '') === '/custom-build/order' ? splitOrderLink(url.hash) : null;
  } catch {
    return null;
  }
}

export default function CustomerOrdersPage() {
  const { hash } = useLocation();
  const { user, loading } = useAuth();
  const ownerId = user?.id;
  const [loaded, setLoaded] = useState<{ ownerId: string; account: AccountState }>();
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState(() => splitOrderLink(hash));

  useEffect(() => {
    if (pending && window.location.hash === hash) {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    }
  }, [hash, pending]);

  useEffect(() => {
    if (!ownerId) return;
    const controller = new AbortController();
    getAccount(controller.signal)
      .then(account => { if (!controller.signal.aborted) setLoaded({ ownerId, account }); })
      .catch(() => {
        if (!controller.signal.aborted) setLoaded({ ownerId, account: { available: false, customer: null, orders: [] } });
      });
    return () => controller.abort();
  }, [ownerId]);

  const account = loaded?.ownerId === ownerId ? loaded?.account : undefined;
  const customer = account?.customer?.id === ownerId ? account?.customer : null;

  async function saveOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ownerId || !customer || saving) return;
    const form = event.currentTarget;
    const claim = pending ?? parsePrivateLink(String(new FormData(form).get('privateLink') || ''));
    if (!claim) { setStatus('Enter a private build link from this website.'); return; }

    setSaving(true);
    setStatus('');
    try {
      await claimOrder(claim);
      const refreshed = await getAccount();
      setLoaded({ ownerId, account: refreshed });
      setPending(null);
      form.reset();
      setStatus('Your order is saved to your account.');
    } catch (cause) {
      setStatus(cause instanceof Error ? cause.message : 'The order could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  return <section className="account-page pb-16"><div className="studio-wrap max-w-4xl">
    <h1 className="studio-page-title">My orders and bills</h1>
    <p className="my-5 text-purple-100">See your custom PC orders and download statements for confirmed purchases.</p>
    {loading || (ownerId && !account) ? <p role="status">Loading your orders…</p> : !ownerId ? (
      <div className={sheetClass}>
        <p>Sign in to see saved orders and bills. You can also open any private order link from the shop.</p>
        <ActionLink className="mt-4" to="/account">Go to account sign-in</ActionLink>
      </div>
    ) : !customer || !account ? (
      <div className={sheetClass}><p>Order history is temporarily unavailable. You can still open your private order link.</p><ActionLink className="mt-4" variant="secondary" to="/contact">Contact the shop</ActionLink></div>
    ) : (
      <div className="grid gap-6">
        {customer.staff && <div><ActionLink to="/custom-build/manage" variant="secondary">Manage custom orders</ActionLink></div>}
        <div className={sheetClass}>
          <h2 className="text-xl font-semibold">Saved orders</h2>
          {account.orders.length ? <ul className="mt-4 divide-y divide-purple-300/20">{account.orders.map(order => (
            <li key={order.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div><p className="font-semibold">{formatDate(order.createdAt)} · {statusLabels[order.status]}</p><p className="mt-1 text-sm text-purple-100">{order.fulfillment === 'pickup' ? 'Showroom pickup' : 'Shipping'}{order.totalCents === undefined ? '' : ` · ${formatMoney(order.totalCents)}`}</p></div>
              <div className="flex flex-wrap gap-2">
                <ActionLink to={`/custom-build/order?id=${encodeURIComponent(order.id)}`} size="sm" variant="secondary">Open order</ActionLink>
                {order.totalCents !== undefined && <ActionLink to={`/custom-build/order?id=${encodeURIComponent(order.id)}&view=statement`} size="sm" variant="secondary">View bill</ActionLink>}
              </div>
            </li>
          ))}</ul> : <p className="mt-3 text-purple-100">New requests appear here when submitted while you are signed in using your account email.</p>}
        </div>
        <form className={sheetClass} onSubmit={event => void saveOrder(event)}>
          <h2 className="text-xl font-semibold">Save a guest order</h2>
          <p className="mt-2 text-sm text-purple-100">Use a private build link from the shop. The order must use your verified account email.</p>
          {!pending && <label className="mt-4 grid gap-2 text-sm font-semibold">Private order link<input name="privateLink" className={inputClass} maxLength={1100} required /></label>}
          <button type="submit" disabled={saving} className={`${saveButton} mt-4`}>{saving ? 'Saving…' : 'Save order'}</button>
          <p role="status" className="mt-2 text-sm text-purple-100">{status}</p>
        </form>
      </div>
    )}
    <ActionLink to="/account" variant="secondary" className="mt-6">Back to account</ActionLink>
  </div></section>;
}
