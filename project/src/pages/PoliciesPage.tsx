import { Printer } from 'lucide-react';
import ActionLink from '../components/ui/ActionLink';
import { buttonBaseClass, buttonSizeClasses, buttonToneClasses } from '../components/ui/siteStyles';
import { siteConfig } from '../config/site';
import terms from '../../shared/custom-build-terms.json';
import privacy from '../../shared/custom-build-privacy.json';

const linkClass = 'inline-flex min-h-11 items-center font-semibold text-white underline decoration-purple-300 underline-offset-4';

export default function PoliciesPage() {
  return (
    <article className="print-document mx-auto max-w-4xl px-4 pb-16 pt-28 sm:px-6 sm:pt-32">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">Shop policies</h1>
          <p className="mt-3 text-base text-purple-100">Custom PC order terms, warranty coverage, and how we use your information.</p>
        </div>
        <button type="button" onClick={() => window.print()} className={`print-hide ${buttonBaseClass} ${buttonSizeClasses.sm} ${buttonToneClasses.secondary}`}><Printer className="h-4 w-4" aria-hidden="true" /> Print policies</button>
      </div>
      <nav aria-label="Policy sections" className="print-hide my-6 flex flex-wrap gap-x-5 gap-y-1 border-y border-purple-300/30 px-1 py-2">
        <a className={linkClass} href="#order-terms">Order terms</a>
        <a className={linkClass} href="#limited-warranty">Limited warranty</a>
        <a className={linkClass} href="#privacy">Privacy notice</a>
      </nav>
      <div className="space-y-5">
        <section id="order-terms" tabIndex={-1} aria-labelledby="terms-heading" className="rounded-2xl border border-purple-200/25 bg-[#1c1232] p-5 sm:p-8">
          <h2 id="terms-heading" className="text-2xl font-semibold">Custom PC order terms</h2>
          <p className="mt-2 text-sm text-purple-100">Version {terms.version}</p>
          <div className="mt-6 space-y-5">
            {terms.sections.map(section => (
              <section key={section.title} id={/limited.*warranty/i.test(section.title) ? 'limited-warranty' : undefined} tabIndex={/limited.*warranty/i.test(section.title) ? -1 : undefined}>
                <h3 className="text-lg font-semibold">{section.title}</h3>
                <p className="mt-2 whitespace-pre-line leading-relaxed text-purple-100">{section.text}</p>
              </section>
            ))}
          </div>
        </section>
        <section id="privacy" tabIndex={-1} aria-labelledby="privacy-heading" className="rounded-2xl border border-purple-200/25 bg-[#1c1232] p-5 sm:p-8">
          <h2 id="privacy-heading" className="text-2xl font-semibold">Privacy notice</h2>
          <p className="mt-2 text-sm text-purple-100">Version {privacy.version}</p>
          <div className="mt-6 space-y-5">
            {privacy.sections.map(section => (
              <section key={section.title}>
                <h3 className="text-lg font-semibold">{section.title}</h3>
                <p className="mt-2 whitespace-pre-line leading-relaxed text-purple-100">{section.text}</p>
              </section>
            ))}
          </div>
        </section>
        <section className="rounded-2xl border border-purple-200/25 bg-[#1c1232] p-5 sm:p-8">
          <h2 className="text-xl font-semibold">Get a copy or ask a question</h2>
          <p className="mt-2 leading-relaxed text-purple-100">Call {siteConfig.phone} or write to Upgrade Gaming PCs LLC, 8048 Miller Rd Ste B, Swartz Creek, MI 48473 for a free paper copy of the limited warranty. Contact the shop for accessible formats or help with your account or order.</p>
          <ActionLink to="/contact" variant="secondary" className="print-hide mt-4">Contact the shop</ActionLink>
        </section>
      </div>
    </article>
  );
}
