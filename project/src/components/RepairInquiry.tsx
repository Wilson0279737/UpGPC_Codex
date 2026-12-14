import { useRef, useState } from 'react';
import { ArrowUpRight, Check, ChevronDown, Copy, Cpu, Mail, Monitor, RefreshCw, Wrench } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { siteConfig } from '../config/site';
import { useShopMotion } from './experience/useExperienceMotion';

const options = [
  {
    slug: 'repairs',
    label: 'Repair',
    icon: Wrench,
    prompt: 'What’s wrong?',
    hint: 'My PC turns on but the screen stays black.',
    ask: 'What would it cost to check and repair it?',
  },
  {
    slug: 'upgrades',
    label: 'Upgrade',
    icon: Cpu,
    prompt: 'What do you want to improve?',
    hint: 'I’d like smoother gameplay at 1440p.',
    ask: 'Which parts would fit, and what would the upgrade cost?',
  },
  {
    slug: 'custom-builds',
    label: 'Custom build',
    icon: Monitor,
    prompt: 'What do you want to play?',
    hint: 'I play Apex and want to stream it too.',
    ask: 'Could you recommend a build and quote the full price?',
  },
  {
    slug: 'trade-ins',
    label: 'Trade-in',
    icon: RefreshCw,
    prompt: 'What are you trading in?',
    hint: 'A working gaming PC with an RTX 2060.',
    ask: 'How can I get a trade-in estimate?',
  },
];

const symptoms = [
  'Won’t turn on',
  'Slow or freezing',
  'Crashing or blue screens',
  'No display',
  'Overheating or noise',
];
type Draft = { topic: string; model: string; details: string };

export default function RepairInquiry({ service }: { service?: string }) {
  const [params] = useSearchParams();
  const initial = service ?? params.get('service');
  const [selected, setSelected] = useState(initial);
  const option = options.find((item) => item.slug === selected) ?? options[0];
  const { slug, label, prompt, hint, ask } = option;
  const custom = slug === 'custom-builds';
  const repair = slug === 'repairs';
  const ready = useShopMotion()?.ready;
  // Switching categories preserves each draft independently, only in this component.
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const draft = drafts[slug] ?? { topic: '', model: '', details: '' };
  const { topic, model, details } = draft;
  const [touched, setTouched] = useState(false);
  const message = useRef<HTMLTextAreaElement>(null);
  const [copyResult, setCopyResult] = useState<{ body: string; success: boolean }>();

  const update = (changes: Partial<Draft>) =>
    setDrafts((previous) => ({
      ...previous,
      [slug]: { ...draft, ...changes },
    }));
  const modelLabel = custom ? 'Budget' : 'PC model or parts';
  const missing = !topic && !details.trim();
  const error = touched && missing;
  const body = [
    'Hello Upgrade Gaming PCs,',
    '',
    label + (topic ? ' — ' + topic : ''),
    model.trim() && modelLabel + ' — ' + model.trim(),
    details.trim(),
    ask,
  ]
    .filter((line, index) => index === 1 || line)
    .join('\r\n');
  // A maxlength boundary can split a surrogate pair. Keep mailto encoding safe.
  const safeBody = Array.from(body, (char) =>
    char.length === 1 && char.charCodeAt(0) >= 0xd800 && char.charCodeAt(0) <= 0xdfff ? '\uFFFD' : char,
  ).join('');
  const href =
    siteConfig.emailHref +
    '?subject=' +
    encodeURIComponent(label + ' inquiry') +
    '&body=' +
    encodeURIComponent(safeBody);
  const copied = copyResult?.body === body ? copyResult.success : undefined;
  const copyDraft = async () => {
    try {
      await navigator.clipboard.writeText(body);
      setCopyResult({ body, success: true });
    } catch {
      setCopyResult({ body, success: false });
    }
  };

  return (
    <section id="repair-inquiry" className="service-inquiry" aria-labelledby="repair-inquiry-title">
      <h2 id="repair-inquiry-title">{service ? label + ' inquiry' : 'How can we help?'}</h2>
      <fieldset className="service-fields" disabled={!ready}>
        <legend className="sr-only">Prepare an email to the shop</legend>
        {!service && (
          <fieldset className="desk-picker">
            <legend className="sr-only">Choose a service</legend>
            {options.map(({ slug: value, label: title, icon: Icon }) => (
              <label key={value}>
                <input
                  type="radio"
                  name="service"
                  className="sr-only"
                  value={value}
                  checked={slug === value}
                  onChange={() => {
                    setSelected(value);
                    setTouched(false);
                  }}
                />
                <span>
                  <Icon size={21} aria-hidden="true" />
                  {title}
                </span>
              </label>
            ))}
          </fieldset>
        )}
        {repair && (
          <div className="desk-field">
            <label htmlFor="repair-topic">Problem</label>
            <select
              id="repair-topic"
              value={topic}
              onChange={(event) => update({ topic: event.target.value })}
            >
              <option value="">Describe it below</option>
              {symptoms.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </div>
        )}
        <div className="desk-field">
          <label htmlFor="repair-model">
            {modelLabel} <span>(optional)</span>
          </label>
          <input
            id="repair-model"
            maxLength={100}
            value={model}
            onChange={(event) => update({ model: event.target.value })}
            placeholder={custom ? 'Your spending limit' : 'Leave blank if unsure'}
            autoComplete="off"
          />
        </div>
        <div className="desk-field desk-message">
          <label htmlFor="repair-details">
            {topic ? 'More details' : prompt} {topic && <span>(optional)</span>}
          </label>
          <textarea
            id="repair-details"
            ref={message}
            maxLength={300}
            rows={3}
            value={details}
            onChange={(event) => update({ details: event.target.value })}
            onBlur={() => setTouched(true)}
            placeholder={hint}
            aria-required={!topic}
            aria-invalid={error}
            aria-describedby={error ? 'repair-error repair-privacy' : 'repair-privacy'}
            autoComplete="off"
          />
          <p role="alert" id="repair-error">
            {error
              ? repair
                ? 'Pick a problem or describe it in a few words.'
                : 'Add a short description to start your email.'
              : ''}
          </p>
          <p id="repair-privacy">Leave out passwords, private files and payment information.</p>
        </div>
        <details className="desk-fold desk-preview">
          <summary>
            <Mail size={18} aria-hidden="true" />
            Preview email
            <ChevronDown size={18} aria-hidden="true" />
          </summary>
          <p>
            To <a href={siteConfig.emailHref}>{siteConfig.email}</a>
          </p>
          <pre>{body}</pre>
          <button className="desk-link" type="button" onClick={copyDraft} disabled={missing}>
            {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}Copy
            draft
          </button>
          <span role="status">
            {copied === true
              ? 'Copied.'
              : copied === false
                ? 'Select the text above and copy it manually.'
                : ''}
          </span>
        </details>
        <div className="desk-send">
          {ready && missing ? (
            <button
              className="studio-button"
              type="button"
              onClick={() => {
                setTouched(true);
                message.current?.focus();
              }}
            >
              Open email draft
              <ArrowUpRight size={18} aria-hidden="true" />
            </button>
          ) : (
            <a className="studio-button" href={ready ? href : siteConfig.emailHref}>
              Open email draft
              <ArrowUpRight size={18} aria-hidden="true" />
            </a>
          )}
          <p>Review and send in your email app.</p>
        </div>
      </fieldset>
    </section>
  );
}
