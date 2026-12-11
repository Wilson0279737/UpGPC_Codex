import { createElement, useEffect, useRef, useState } from 'react';

type Environment = 'sandbox' | 'live';

type VenmoSession = {
  start: (options: { presentationMode: 'auto' }, order: Promise<{ orderId: string }>) => Promise<void>;
  destroy?: () => void;
  hasReturned?: () => boolean;
  resume?: () => Promise<void>;
};

type PayPalSdk = {
  createInstance: (options: { clientId: string; components: ['venmo-payments']; pageType: 'checkout' }) => Promise<{
    findEligibleMethods: (options: { currencyCode: 'USD' }) => Promise<{ isEligible: (method: 'venmo') => boolean }>;
    createVenmoOneTimePaymentSession: (options: {
      onApprove: (data: { orderId: string }) => Promise<void>;
      onCancel: () => void;
      onError: () => void;
    }) => VenmoSession;
  }>;
};

type VenmoCheckoutProps = {
  clientId: string;
  environment: Environment;
  disabled?: boolean;
  reference?: string;
  start: () => Promise<string>;
  approve: (reference: string) => Promise<void>;
  onCancel?: () => void;
};

const sdkSources: Record<Environment, string> = {
  sandbox: 'https://www.sandbox.paypal.com/web-sdk/v6/core',
  live: 'https://www.paypal.com/web-sdk/v6/core',
};
const sdkLoads = new Map<Environment, Promise<PayPalSdk>>();

function loadSdk(environment: Environment) {
  const currentLoad = sdkLoads.get(environment);
  if (currentLoad) return currentLoad;
  const script = document.createElement('script');
  script.src = sdkSources[environment];
  script.async = true;
  const load = new Promise<PayPalSdk>((resolve, reject) => {
    const fail = () => {
      window.clearTimeout(timeout);
      script.remove();
      sdkLoads.delete(environment);
      reject(new Error('Venmo checkout could not load.'));
    };
    const timeout = window.setTimeout(fail, 10000);
    script.addEventListener('load', () => {
      const sdk = (window as Window & { paypal?: PayPalSdk }).paypal;
      if (!sdk?.createInstance) {
        fail();
        return;
      }
      window.clearTimeout(timeout);
      resolve(sdk);
    }, { once: true });
    script.addEventListener('error', fail, { once: true });
  });
  sdkLoads.set(environment, load);
  document.head.append(script);
  return load;
}

export function VenmoCheckout(props: VenmoCheckoutProps) {
  const { clientId, environment, disabled = false } = props;
  const latestProps = useRef(props);
  const session = useRef<VenmoSession | null>(null);
  const openedReference = useRef<string>();
  const inFlight = useRef(false);
  const [availability, setAvailability] = useState<'loading' | 'unavailable' | 'ready'>('loading');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    latestProps.current = props;
  }, [props]);

  function finish(nextMessage: string) {
    inFlight.current = false;
    setBusy(false);
    setMessage(nextMessage);
  }

  useEffect(() => {
    let active = true;
    setAvailability('loading');
    openedReference.current = undefined;
    async function prepare() {
      const sdk = await loadSdk(environment);
      if (!active) return;
      const instance = await sdk.createInstance({ clientId, components: ['venmo-payments'], pageType: 'checkout' });
      if (!active) return;
      const eligible = await instance.findEligibleMethods({ currencyCode: 'USD' });
      if (!active) return;
      if (!eligible.isEligible('venmo')) {
        setAvailability('unavailable');
        return;
      }
      const prepared = instance.createVenmoOneTimePaymentSession({
        onApprove: async ({ orderId }) => {
          if (!active) return;
          const expected = openedReference.current ?? latestProps.current.reference;
          if (!expected || orderId !== expected) {
            finish('Venmo returned a different checkout. Use Verify payment to check your order.');
            throw new Error('Unexpected Venmo order reference.');
          }
          try {
            await latestProps.current.approve(orderId);
            if (active) finish('');
          } catch (error) {
            if (active) finish('We couldn’t confirm Venmo yet. Use Verify payment to check your order.');
            throw error;
          }
        },
        onCancel: () => {
          if (!active) return;
          finish('You closed Venmo. You can reopen the same checkout.');
          latestProps.current.onCancel?.();
        },
        onError: () => {
          if (active && inFlight.current) finish('Venmo couldn’t finish. Check your payment status before retrying.');
        },
      });
      session.current = prepared;
      setAvailability('ready');
      if (latestProps.current.reference && prepared.hasReturned?.() && prepared.resume) {
        inFlight.current = true;
        setBusy(true);
        await prepared.resume();
      }
    }
    void prepare().catch(() => {
      if (!active) return;
      if (inFlight.current) {
        finish('We couldn’t confirm Venmo yet. Use Verify payment to check your order.');
      } else {
        setAvailability('unavailable');
      }
    });
    return () => {
      active = false;
      session.current?.destroy?.();
      session.current = null;
      inFlight.current = false;
    };
  }, [clientId, environment]);

  const begin = async () => {
    const prepared = session.current;
    if (!prepared || disabled || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage('');
    const order = Promise.resolve().then(props.start).then(reference => {
      if (!/^[A-Z0-9]{1,36}$/.test(reference)) throw new Error('Invalid Venmo order reference.');
      openedReference.current = reference;
      return { orderId: reference };
    });
    // PayPal can reject before it consumes the order promise if the browser blocks the payment UI.
    void order.catch(() => {});
    try {
      // Give PayPal the promise immediately so it can open Venmo from the button click.
      await prepared.start({ presentationMode: 'auto' }, order);
    } catch {
      if (session.current === prepared && inFlight.current) {
        finish('Venmo couldn’t open. Check your payment status before retrying.');
      }
    }
  };

  return (
    <div>
      {availability === 'ready' && createElement('venmo-button', {
        type: 'pay',
        onClick: begin,
        disabled: disabled || busy ? 'true' : undefined,
        'aria-disabled': disabled || busy,
      })}
      <p role="status" className="text-sm text-neutral-300">
        {availability === 'loading' && 'Checking Venmo availability…'}
        {availability === 'unavailable' && 'Venmo is unavailable for this checkout.'}
        {busy && 'Waiting for Venmo…'}
        {message}
      </p>
    </div>
  );
}
