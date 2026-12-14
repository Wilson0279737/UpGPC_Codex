import { useState } from 'react';
import { ArrowRight, ArrowUpRight, Check, Copy, Phone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { siteConfig } from '../config/site';

const topics = ['Won’t turn on', 'Slow or freezing', 'Crashing or blue screens', 'No display', 'Overheating or noise', 'Upgrade or compatibility', 'Other'];

export default function RepairInquiry() {
  const [topic, setTopic] = useState('');
  const [model, setModel] = useState('');
  const [details, setDetails] = useState('');
  const [copyResult, setCopyResult] = useState<{ body: string; success: boolean }>();

  const body = [
    'Hello Upgrade Gaming PCs,', '',
    'I would like help with: ' + (topic || 'Computer service'),
    'Computer model or specs: ' + (model.trim() || 'Not sure'),
    'Details: ' + (details.trim() || 'I can explain when we talk.'), '',
    'Could you let me know the next step and any diagnostic or repair charges?',
  ].join('\r\n');
  // A maxlength boundary can split a surrogate pair. Keep mailto encoding safe.
  const safeBody = Array.from(body, char => char.length === 1 && char.charCodeAt(0) >= 0xd800 && char.charCodeAt(0) <= 0xdfff ? '\uFFFD' : char).join('');
  const href = siteConfig.emailHref + '?subject=' + encodeURIComponent('Computer service inquiry') + '&body=' + encodeURIComponent(safeBody);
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
      <div>
        <p className="desk-label">Repair inquiry</p>
        <h2 id="repair-inquiry-title">What’s happening with your PC?</h2>
        <p className="desk-copy">Describe the problem in your own words. Ask about diagnostic charges and next steps before bringing your PC in.</p>
        <a className="desk-link" href={siteConfig.phoneHref}><Phone size={16} aria-hidden="true" />{siteConfig.phone}</a>
        <p><Link className="desk-link" to="/policies#repairs">Repair and warranty information<ArrowRight size={16} aria-hidden="true" /></Link></p>
      </div>
      <div className="service-fields" role="group" aria-label="Prepare an email">
        <label htmlFor="repair-topic">What do you need help with?</label>
        <select id="repair-topic" value={topic} onChange={event => setTopic(event.target.value)}>
          <option value="">Choose a topic</option>
          {topics.map(value => <option key={value}>{value}</option>)}
        </select>
        <label htmlFor="repair-model">Computer model or parts <span>(optional)</span></label>
        <input id="repair-model" maxLength={100} value={model} onChange={event => setModel(event.target.value)} placeholder="e.g. Custom desktop" autoComplete="off" />
        <label htmlFor="repair-details">What happened? <span>(optional)</span></label>
        <textarea id="repair-details" maxLength={300} rows={3} value={details} onChange={event => setDetails(event.target.value)} placeholder="What did you notice, and when did it start?" aria-describedby="repair-privacy" autoComplete="off" />
        <p id="repair-privacy">Leave out passwords, recovery keys, payment details and personal files.</p>
        <a className="studio-button" href={href} aria-label="Open email draft ↗">Open email draft<ArrowUpRight size={18} aria-hidden="true" /></a>
        <p>Review and send in your email app. This page doesn’t submit or save your answers.</p>
        <details>
          <summary>Preview or copy draft</summary>
          <p>To <a href={siteConfig.emailHref}>{siteConfig.email}</a></p>
          <pre>{body}</pre>
          <button className="desk-link" type="button" onClick={copyDraft}>
            {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}Copy draft
          </button>
          <span role="status">{copied === true ? 'Copied.' : copied === false ? 'Select the text above and copy it manually.' : ''}</span>
        </details>
      </div>
    </section>
  );
}
