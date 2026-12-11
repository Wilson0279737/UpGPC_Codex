import { useRef, useState } from 'react';
import { Mail } from 'lucide-react';
import { siteConfig } from '../config/site';
import { buttonBaseClass, buttonSizeClasses, buttonToneClasses } from '../components/ui/siteStyles';
import { shippingCountries } from './BuilderCountries';
import type { BuilderDraft } from './BuilderDraft';

const primary = [buttonBaseClass, buttonSizeClasses.md, buttonToneClasses.primary].join(' ');
const secondary = [buttonBaseClass, buttonSizeClasses.md, buttonToneClasses.secondary].join(' ');

type QuoteEmailFallbackProps = {
  draft: BuilderDraft;
  rows: { label: string; model: string }[];
  notes: string;
  uncertain: boolean;
};

export default function QuoteEmailFallback({ draft, rows, notes, uncertain }: QuoteEmailFallbackProps) {
  const preview = useRef<HTMLDetailsElement>(null);
  const copyField = useRef<HTMLTextAreaElement>(null);
  const [copyMessage, setCopyMessage] = useState('');
  const country = shippingCountries.find(item => item.code === draft.country)?.name ?? draft.country;
  const delivery = draft.fulfillment === 'pickup' ? 'Pickup at the Swartz Creek shop' :
    ['Shipping to', country, draft.postalCode.trim()].filter(Boolean).join(' ');
  const body = [
    'Hi Upgrade Gaming PCs,',
    '',
    'I’d like a quote for a custom PC.',
    '',
    delivery,
    draft.allowTestedParts ? 'Tested trade-in parts are welcome.' : 'New parts only.',
    '',
    ...(rows.length ? rows.map(row => [row.label, row.model].join(': ')) : ['Please recommend parts for my build.']),
    ...(notes.trim() ? ['', 'Games, budget, or other details', notes.trim()] : []),
  ].join('\r\n');
  const subject = new URLSearchParams({ subject: 'Custom PC quote request' }).toString().replace(/\+/g, '%20');
  const message = new URLSearchParams({ body }).toString().replace(/\+/g, '%20');
  const blankDraft = [siteConfig.emailHref, subject].join('?');
  const filledDraft = [blankDraft, message].join('&');
  const useBlankDraft = filledDraft.length > 1800;

  async function copy() {
    try {
      await navigator.clipboard.writeText(body);
      setCopyMessage('Build details copied.');
    } catch {
      if (preview.current) preview.current.open = true;
      copyField.current?.select();
      copyField.current?.focus();
      setCopyMessage('Select and copy your build details below.');
    }
  }

  return (
    <section className="rounded-xl border border-purple-200/25 bg-white/5 p-3.5" aria-label="Request by email">
      <h3 className="font-semibold text-white">Request by email</h3>
      <p className="mt-1 text-sm leading-relaxed text-purple-100">
        {useBlankDraft ? 'Copy your build details first, then paste them into your email draft.' : 'Open a draft with your parts and preferences, then send it from your email app.'}
        {uncertain && ' If you already tried the online form, mention that in your message.'}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <a className={primary} href={useBlankDraft ? blankDraft : filledDraft}><Mail className="h-4 w-4" aria-hidden="true" /> Open email draft</a>
        <button type="button" className={secondary} onClick={() => void copy()}>Copy build details</button>
      </div>
      <p className="mt-1 text-sm text-purple-100" role="status">{copyMessage}</p>
      <details ref={preview} className="mt-2 text-sm text-purple-100">
        <summary className="min-h-11 cursor-pointer content-center underline underline-offset-4">Review build details</summary>
        <textarea ref={copyField} aria-label="Build details to send" readOnly rows={8} value={body} className="w-full rounded-lg border border-purple-200/35 bg-slate-950/60 p-2 text-white" />
        <p className="mt-2 break-all">Send to {siteConfig.email}.</p>
      </details>
    </section>
  );
}
