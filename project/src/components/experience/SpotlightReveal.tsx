import { useState, type PointerEvent } from 'react';
import { clamp } from './useExperienceMotion';

export default function SpotlightReveal({ enabled }: { enabled: boolean }) {
  const [point, setPoint] = useState({ x: 50, y: 50 });
  const [reveal, setReveal] = useState(false);
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!enabled || event.pointerType === 'touch' && event.buttons === 0) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    setPoint({ x: clamp((event.clientX - bounds.left) / bounds.width) * 100, y: clamp((event.clientY - bounds.top) / bounds.height) * 100 });
  };
  return <section id="spotlight-reveal" className="exp-section" aria-labelledby="spotlight-title">
    <div className="exp-section-head"><div><p className="exp-eyebrow">Look a little closer</p><h2 id="spotlight-title">More than a listing.</h2></div><p>Photos are a start. Come in, see the hardware, and ask us about the details that matter to you.</p></div>
    <div className={`exp-spotlight ${reveal ? 'is-revealed' : ''}`} onPointerMove={move} onPointerDown={move}>
      <div className="exp-spotlight-base"><img src="/optimized/responsive/hero-products-glamor-975.webp" alt="Gaming PC on display at Upgrade Gaming PCs" loading="lazy" width="975" height="1300" /><span>See beyond the surface.</span></div>
      <div className="exp-spotlight-under" style={{ clipPath: reveal || !enabled ? 'inset(0)' : `circle(145px at ${point.x}% ${point.y}%)` }}>
        <img src="/optimized/responsive/home-hero-1280.webp" alt="A closer look at the components inside a showroom PC" loading="lazy" width="1600" height="2133" />
        <div><strong>Real hardware.<br />Ready for a closer look.</strong><span>Try a PC in the showroom before you decide.</span></div>
      </div>
      {enabled && !reveal && <span className="exp-light-ring" style={{ left: `${point.x}%`, top: `${point.y}%` }} aria-hidden="true" />}
    </div>
    <div className="exp-surface-controls"><p>{enabled ? 'Move your pointer or drag your finger to look inside.' : 'The full reveal is shown with motion paused.'}</p><button className="exp-small-button" type="button" aria-pressed={reveal} onClick={() => setReveal(value => !value)} disabled={!enabled}>{reveal ? 'Use spotlight' : 'Reveal everything'}</button></div>
  </section>;
}
