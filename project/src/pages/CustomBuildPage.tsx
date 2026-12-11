import { ArrowDown, ArrowRight, Camera, CheckCircle2, MapPin, Shield, Truck } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import ResponsiveImage from '../components/ui/ResponsiveImage';
import { buttonBaseClass, buttonSizeClasses, buttonToneClasses } from '../components/ui/siteStyles';
import { siteConfig } from '../config/site';
import { shippingCountries } from '../custom-build/BuilderCountries';
import { initialDraft, readBuildDraft, saveBuildDraft, type BuilderDraft } from '../custom-build/BuilderDraft';
import BuilderParts, { builderFieldClass } from '../custom-build/BuilderParts';
import { buildFeeCents, categories, formatMoney, getCompatibilityIssues, getPart, presets, type CategoryId } from '../custom-build/catalog';
import { getAccount } from '../custom-build/customerAccount';
import { useGpuPrices, type GpuPrices } from '../custom-build/gpuPrices';
import QuoteEmailFallback from '../custom-build/QuoteEmailFallback';

const primaryButton = `${buttonBaseClass} ${buttonSizeClasses.md} ${buttonToneClasses.primary}`;
const secondaryButton = `${buttonBaseClass} ${buttonSizeClasses.md} ${buttonToneClasses.secondary}`;
const panel = 'rounded-2xl border border-purple-200/25 bg-slate-950/50 p-4 shadow-lg sm:p-5';

type SelectedPart = { category: CategoryId; label: string; model: string; specialOrder?: boolean; estimate?: GpuPrices[string] };
const checkedTime = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' });

function CustomBuildHero() {
  return (
    <section className="relative isolate grid min-h-[22rem] overflow-hidden rounded-[1.65rem] border border-purple-200/30 bg-[#180e2d] shadow-2xl md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div className="relative z-10 flex flex-col items-start justify-center bg-gradient-to-r from-[#180e2d] via-[#180e2d]/95 to-[#180e2d]/65 px-5 py-8 sm:px-9 sm:py-10 md:bg-none lg:px-12">
        <h1 className="max-w-xl text-4xl font-bold leading-none tracking-tight text-white sm:text-5xl lg:text-6xl">Build your PC</h1>
        <p className="mt-4 max-w-lg text-base leading-relaxed text-purple-50 sm:text-lg">Start with a recommended gaming PC or choose the exact parts. We assemble and test your build here in Swartz Creek.</p>
        <div className="mt-6 flex flex-wrap gap-2.5">
          <a href="#build-start" className={primaryButton}>Start your build <ArrowDown className="h-5 w-5" aria-hidden="true" /></a>
          <a href="#build-parts-heading" className={secondaryButton}>Choose parts <ArrowRight className="h-5 w-5" aria-hidden="true" /></a>
        </div>
        <div className="mt-6 grid gap-2 text-sm text-purple-100 sm:flex sm:flex-wrap sm:gap-5">
          <span className="inline-flex items-center gap-2"><Shield className="h-4 w-4 text-purple-300" aria-hidden="true" /> {formatMoney(buildFeeCents)} assembly and testing</span>
          <span className="inline-flex items-center gap-2"><MapPin className="h-4 w-4 text-purple-300" aria-hidden="true" /> Showroom pickup or shipping</span>
          <span className="inline-flex items-center gap-2 md:hidden"><Camera className="h-4 w-4 text-purple-300" aria-hidden="true" /> Photos before final payment</span>
        </div>
      </div>

      <div className="absolute inset-0 -z-10 md:relative md:z-auto">
        <ResponsiveImage
          src="/optimized/hero-products-glamor.jpg"
          alt="Illuminated custom gaming PC assembled by Upgrade Gaming PCs"
          sizes="(min-width: 1152px) 490px, (min-width: 768px) 42vw, 100vw"
          className="absolute inset-0 h-full w-full object-cover object-[center_59%]"
          fetchPriority="high"
          decoding="async"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#180e2d]/80 via-transparent to-transparent" />
        <div className="absolute inset-y-0 left-0 hidden w-16 bg-gradient-to-r from-[#180e2d] to-transparent md:block" />
        <div className="absolute inset-x-4 bottom-4 hidden items-center gap-2 rounded-xl border border-white/25 bg-slate-950/80 px-3.5 py-3 text-sm font-semibold text-white backdrop-blur md:flex">
          <Camera className="h-4 w-4 shrink-0 text-purple-200" aria-hidden="true" /> Photos of your finished PC before final payment
        </div>
      </div>
    </section>
  );
}

function BuildPricing({ rows }: { rows: SelectedPart[] }) {

  return (
    <section className={panel} aria-labelledby="build-estimate-heading">
      <h2 id="build-estimate-heading" className="text-xl font-bold text-white">Build pricing</h2>
      <p className="mt-1 text-sm leading-relaxed text-purple-100">We check current part costs and availability, then send your itemized total in USD. You’ll see the full price before paying.</p>
      <dl className="mt-4 space-y-2.5 text-sm">
        {rows.map((row) => (
          <div key={row.category} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
            <dt className="break-words text-purple-100">{row.label}</dt>
            <dd className="text-right font-medium text-white">
              {row.estimate ? (
                <>
                  {formatMoney(row.estimate.priceCents)} est.
                  <time dateTime={row.estimate.checkedAt} className="block text-xs font-normal text-purple-100">
                    Checked {checkedTime.format(Date.parse(row.estimate.checkedAt))}
                  </time>
                </>
              ) : 'Included in quote'}
            </dd>
          </div>
        ))}
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <dt className="text-purple-100">Assembly &amp; testing</dt>
          <dd className="font-medium text-white">{formatMoney(buildFeeCents)}</dd>
        </div>
      </dl>
    </section>
  );
}

const fulfillmentMethods = [
  { value: 'pickup', label: 'Pick up at the shop', icon: MapPin },
  { value: 'shipping', label: 'Ship my PC', icon: Truck },
] as const;

type BuildRequestProps = {
  draft: BuilderDraft;
  updateDraft: (changes: Partial<BuilderDraft>) => void;
  rows: SelectedPart[];
  issues: string[];
};

function BuildRequest({ draft, updateDraft, rows, issues }: BuildRequestProps) {
  const [intake, setIntake] = useState<'checking' | 'online' | 'email'>('checking');
  const [isSubmitting, setSubmitting] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const [orderPath, setOrderPath] = useState('');
  const [copyMessage, setCopyMessage] = useState('');
  const lastAttempt = useRef<{ fingerprint: string; requestId: string }>();
  const submissionInProgress = useRef(false);
  const confirmationHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (orderPath) confirmationHeading.current?.focus();
  }, [orderPath]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort(), 5000);
    async function checkIntake() {
      let available = false;
      try {
        const response = await fetch('/api/custom-build?availability=1', { signal: controller.signal, cache: 'no-store' });
        available = response.ok && (await response.json())?.acceptsRequests === true;
      } catch { /* The build can still be sent by email. */ }
      finally { window.clearTimeout(timeout); }
      if (active) setIntake(available ? 'online' : 'email');
    }
    void checkIntake();
    return () => { active = false; window.clearTimeout(timeout); controller.abort(); };
  }, []);

  useEffect(() => {
    if (intake !== 'online') return;
    const controller = new AbortController();
    getAccount(controller.signal).then(({ customer }) => {
      if (!customer || controller.signal.aborted) return;
      setCustomerName(value => value || customer.name || '');
      setCustomerEmail(value => value || customer.email);
    }).catch(() => { /* The guest request remains available. */ });
    return () => controller.abort();
  }, [intake]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (intake !== 'online' || submissionInProgress.current) return;
    if (issues.length) {
      setError('Resolve the compatibility issues in your parts list so we can quote the build.');
      return;
    }

    const details = {
      name: customerName.trim(),
      email: customerEmail.trim(),
      notes: notes.trim(),
      fulfillment: draft.fulfillment,
      country: draft.fulfillment === 'shipping' ? draft.country : 'US',
      postalCode: draft.fulfillment === 'shipping' ? draft.postalCode.trim() : '',
      allowTestedParts: draft.allowTestedParts,
      parts: rows.map((row) => ({ category: row.category, model: row.model, specialOrder: row.specialOrder === true })),
    };
    const fingerprint = JSON.stringify(details);
    submissionInProgress.current = true;
    setSubmitting(true);
    setError('');
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12000);

    try {
      const requestId = lastAttempt.current?.fingerprint === fingerprint ? lastAttempt.current.requestId : crypto.randomUUID();
      lastAttempt.current = { fingerprint, requestId };
      const response = await fetch('/api/custom-build', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ ...details, requestId }),
      });
      const result: { orderId?: string; accessToken?: string; linkedToAccount?: boolean; error?: string } | null = await response.json().catch(() => null);
      if (!response.ok && response.status < 500 && response.status !== 429) {
        setError(typeof result?.error === 'string' ? result.error : 'We couldn’t send your request. Check your details and try again.');
        return;
      }
      if (!response.ok || !result?.orderId || !/^[a-f\d]{24}$/.test(result.orderId) ||
        (result.linkedToAccount !== true && !/^[A-Za-z0-9_-]{43}$/.test(result.accessToken ?? ''))) {
        throw new Error('The order service did not confirm the request.');
      }
      setOrderPath(result.linkedToAccount ? `/custom-build/order?id=${encodeURIComponent(result.orderId)}` :
        `/custom-build/order#${encodeURIComponent(result.orderId)}.${encodeURIComponent(result.accessToken ?? '')}`);
      lastAttempt.current = undefined;
    } catch {
      setUncertain(true);
      setError('We couldn’t confirm your request. Try again with the same details or use email below.');
    } finally {
      window.clearTimeout(timeout);
      submissionInProgress.current = false;
      setSubmitting(false);
    }
  }

  async function copyOrderLink() {
    try {
      await navigator.clipboard.writeText(new URL(orderPath, window.location.origin).href);
      setCopyMessage('Order link copied.');
    } catch {
      setCopyMessage('Open your order page and copy the address from your browser.');
    }
  }

  if (orderPath) {
    return (
      <section id="build-request" className={panel} aria-labelledby="build-request-confirmation">
        <CheckCircle2 className="mb-3 h-7 w-7 text-emerald-300" aria-hidden="true" />
        <h2 id="build-request-confirmation" ref={confirmationHeading} tabIndex={-1} className="text-xl font-bold text-white">Build request received</h2>
        <p className="mt-2 text-sm leading-relaxed text-purple-100">{orderPath.includes('#') ? 'Save your private order link to see your quote, finished build photos, payment links, and delivery status.' : 'Your request is saved in My orders. Open it to see your quote and build updates.'}</p>
        <Link to={orderPath} className={`${primaryButton} mt-4 w-full`}>View your order <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
        {orderPath.includes('#') && <button type="button" className={`${secondaryButton} mt-2 w-full`} onClick={copyOrderLink}>Copy private order link</button>}
        <p className="mt-1 text-sm text-purple-100" role="status">{copyMessage}</p>
      </section>
    );
  }

  return (
    <section id="build-request" className={panel} aria-labelledby="build-request-heading">
      <h2 id="build-request-heading" className="text-xl font-bold text-white">Request your quote</h2>
      <p className="mt-1 text-sm leading-relaxed text-purple-100">Review the confirmed price and timing before paying a deposit.</p>
      <div className="mt-2 flex flex-wrap gap-x-4 text-sm text-purple-100">
        <Link to="/policies#limited-warranty" className="inline-flex min-h-11 items-center underline underline-offset-4">Limited warranty</Link>
        <Link to="/policies#privacy" className="inline-flex min-h-11 items-center underline underline-offset-4">Privacy notice</Link>
      </div>
      <form className="mt-4" onSubmit={submit}>
        <fieldset className="space-y-4" disabled={isSubmitting}>
          <fieldset>
            <legend className="text-sm font-semibold text-white">How should we get your PC to you?</legend>
            <div className="mt-2 grid gap-2">
              {fulfillmentMethods.map(({ value, label, icon: Icon }) => (
                <label key={value} className={`flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm text-white ${draft.fulfillment === value ? 'border-purple-300/70 bg-purple-700/30 font-semibold' : 'border-purple-200/25 bg-white/5'}`}>
                  <input type="radio" name="fulfillment" value={value} checked={draft.fulfillment === value} onChange={() => updateDraft({ fulfillment: value })} className="h-4 w-4 accent-purple-500" />
                  <Icon className="h-4 w-4 text-purple-200" aria-hidden="true" /> {label}
                </label>
              ))}
            </div>
          </fieldset>

          {draft.fulfillment === 'pickup' ? (
            <p className="text-sm leading-relaxed text-purple-100">
              Pickup at <a href={siteConfig.googleMapsUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-white underline underline-offset-4">8048 Miller Rd Ste B, Swartz Creek, MI 48473</a>.
            </p>
          ) : (
            <div className="grid gap-3">
              <label className="grid gap-1.5 text-sm font-semibold text-white">
                Destination country
                <select className={builderFieldClass} value={draft.country} onChange={(event) => updateDraft({ country: event.target.value, postalCode: '' })} autoComplete="country">
                  <option value="US">United States</option>
                  <optgroup label="Other destinations">{shippingCountries.filter(({ code }) => code !== 'US').map(({ code, name }) => <option key={code} value={code}>{name}</option>)}</optgroup>
                </select>
              </label>
              <label className="grid gap-1.5 text-sm font-semibold text-white">
                {draft.country === 'US' ? 'ZIP code' : 'Postal code (if applicable)'}
                <input
                  className={builderFieldClass}
                  autoComplete="postal-code"
                  value={draft.postalCode}
                  onChange={(event) => updateDraft({ postalCode: event.target.value })}
                  required={draft.country === 'US'}
                  inputMode={draft.country === 'US' ? 'numeric' : undefined}
                  pattern={draft.country === 'US' ? '[0-9]{5}(-[0-9]{4})?' : undefined}
                  maxLength={draft.country === 'US' ? 10 : 20}
                />
              </label>
              <p className="text-sm leading-relaxed text-purple-100">Your quote includes customer-paid shipping with coverage. International destinations and any applicable import charges are reviewed before payment.</p>
            </div>
          )}

          {intake === 'online' && <>
            <label className="grid gap-1.5 text-sm font-semibold text-white">Name<input name="name" className={builderFieldClass} autoComplete="name" maxLength={100} value={customerName} onChange={event => setCustomerName(event.target.value)} required /></label>
            <label className="grid gap-1.5 text-sm font-semibold text-white">Email<input name="email" type="email" className={builderFieldClass} autoComplete="email" maxLength={254} value={customerEmail} onChange={event => setCustomerEmail(event.target.value)} required /></label>
          </>}
          <label className="grid gap-1.5 text-sm font-semibold text-white">
            Games, budget, or other details (optional)
            <textarea name="notes" rows={3} maxLength={2000} className={builderFieldClass} placeholder="Fortnite at 1440p, Wi-Fi, a black case…" value={notes} onChange={event => setNotes(event.target.value)} />
          </label>
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-purple-200/25 bg-white/5 px-3 py-3 text-sm leading-relaxed text-purple-50">
            <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-purple-500" checked={draft.allowTestedParts} onChange={(event) => updateDraft({ allowTestedParts: event.target.checked })} />
            Include tested trade-in parts if they improve value
          </label>
          {intake === 'checking' && <p role="status" className="text-sm text-purple-100">Checking online quote requests…</p>}
          {intake === 'online' && <button type="submit" className={`${primaryButton} w-full disabled:cursor-wait disabled:opacity-75`}>{isSubmitting ? 'Sending your request…' : 'Send build request'} <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>}
        </fieldset>
        {error && (
          <p role="alert" className="mt-3 rounded-xl border border-rose-300/40 bg-rose-950/50 p-3 text-sm leading-relaxed text-rose-100">
            {error} Need help? <a href={siteConfig.phoneHref} className="font-semibold underline underline-offset-4">Call {siteConfig.phone}</a>.
          </p>
        )}
        {(intake === 'email' || uncertain) && (
          <div className="mt-4"><QuoteEmailFallback draft={draft} rows={rows} notes={notes} uncertain={uncertain} /></div>
        )}
      </form>
    </section>
  );
}

export default function CustomBuildPage() {
  const [draft, setDraft] = useState(initialDraft);
  const [hydrated, setHydrated] = useState(false);
  const gpuPrices = useGpuPrices();

  useEffect(() => { setDraft(readBuildDraft()); setHydrated(true); }, []);
  useEffect(() => { if (hydrated) saveBuildDraft(draft); }, [draft, hydrated]);

  const issues = getCompatibilityIssues(draft.selection);
  const rows = categories.flatMap(({ id, label }): SelectedPart[] => {
    const specialModel = draft.specialParts[id];
    if (specialModel) return [{ category: id, label, model: specialModel, specialOrder: true }];
    const part = getPart(draft.selection[id]);
    return part ? [{ category: id, label, model: part.name, estimate: id === 'gpu' ? gpuPrices[part.id] : undefined }] : [];
  });

  function updateDraft(changes: Partial<BuilderDraft>) {
    setDraft((previous) => ({ ...previous, ...changes }));
  }

  function setPart(category: CategoryId, value?: { partId: string } | { model: string }) {
    setDraft((previous) => {
      const selection = { ...previous.selection };
      const specialParts = { ...previous.specialParts };
      delete selection[category];
      delete specialParts[category];
      if (value && 'partId' in value) selection[category] = value.partId;
      if (value && 'model' in value) specialParts[category] = value.model;
      return { ...previous, selection, specialParts };
    });
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pb-14 pt-24 sm:px-6 sm:pb-20 sm:pt-28 lg:px-8">
      <CustomBuildHero />
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.53fr)]">
        <div>
          <section id="build-start" className={panel} aria-labelledby="build-start-heading">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <h2 id="build-start-heading" className="text-xl font-bold text-white sm:text-2xl">Choose a starting build</h2>
              <button
                type="button"
                className="min-h-11 text-left text-sm font-semibold text-purple-100 underline underline-offset-4 hover:text-white"
                onClick={() => updateDraft({ presetId: '', selection: {}, specialParts: {} })}
                aria-pressed={!draft.presetId}
              >Start from scratch</button>
            </div>
            <p className="mt-1 text-sm leading-relaxed text-purple-100">Pick the performance you want and customize any part below.</p>
            <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
              {presets.map((preset) => {
                const selected = draft.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`flex min-w-0 flex-col items-start rounded-xl border px-3.5 py-3.5 text-left transition-colors ${selected ? 'border-purple-300/80 bg-purple-700/35' : 'border-purple-200/25 bg-white/5 hover:bg-white/10'}`}
                    aria-pressed={selected}
                    onClick={() => updateDraft({ presetId: preset.id, selection: preset.selection, specialParts: {} })}
                  >
                    <span className="flex w-full items-start justify-between gap-1.5 font-bold leading-tight text-white">{preset.name}{selected && <CheckCircle2 className="h-4 w-4 shrink-0 text-purple-200" aria-hidden="true" />}</span>
                    <span className="mt-1.5 block text-sm leading-relaxed text-purple-100">{preset.summary}</span>
                  </button>
                );
              })}
            </div>
          </section>
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-purple-200/25 bg-slate-950/45 px-3.5 py-2.5 lg:hidden">
            <p className="text-sm font-semibold text-purple-100">{formatMoney(buildFeeCents)} build fee</p>
            <a href="#build-estimate-heading" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-purple-50 underline underline-offset-4">View pricing <ArrowDown className="h-4 w-4" aria-hidden="true" /></a>
          </div>
          <BuilderParts draft={draft} issues={issues} gpuPrices={gpuPrices} onPartChange={setPart} />
        </div>
        <aside className="space-y-4" aria-label="Build pricing and order request">
          <BuildPricing rows={rows} />
          <BuildRequest draft={draft} updateDraft={updateDraft} rows={rows} issues={issues} />
          <section className={panel} aria-labelledby="build-next-heading">
            <h2 id="build-next-heading" className="text-lg font-bold text-white">What happens next?</h2>
            <p className="mt-2 text-sm leading-relaxed text-purple-100">We confirm your parts and your ready date. Assembly typically takes 3–4 days once all parts arrive, with up to 7 days allowed for the build. You’ll see photos and test results from your finished PC before paying the balance.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
