import { useRef, useState, type PointerEvent } from 'react';
import { clamp } from './useExperienceMotion';

export default function BeforeAfterHero() {
  const [position, setPosition] = useState(50);
  const surface = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragging.current || !surface.current) return;
    const bounds = surface.current.getBoundingClientRect();
    setPosition(Math.round(clamp((event.clientX - bounds.left) / bounds.width) * 100));
  };
  return <section id="before-after" className="exp-comparison" aria-labelledby="comparison-title">
    <div ref={surface} className="exp-comparison-stage" onPointerDown={event => {
      dragging.current = true; event.currentTarget.setPointerCapture(event.pointerId); move(event);
    }} onPointerMove={move} onPointerUp={() => { dragging.current = false; }} onPointerCancel={() => { dragging.current = false; }}>
      <div className="exp-hero-scene exp-hero-scene--shop">
        <img src="/optimized/responsive/storefront-interior-1280.webp" alt="Inside the Upgrade Gaming PCs showroom" width="1600" height="1200" fetchPriority="high" />
        <div><p>Beyond the screen</p><h2 id="comparison-title">A real shop.<br />Real people.</h2><span>Swartz Creek, Michigan</span></div>
      </div>
      <div className="exp-hero-scene exp-hero-scene--pc" style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}>
        <img src="/optimized/responsive/home-hero-1280.webp" alt="RGB-lit gaming PC in the Upgrade Gaming PCs showroom" width="1600" height="2133" fetchPriority="high" />
        <div><p>Behind the glass</p><h2>Your next<br />possibility.</h2><span>Gaming PCs. Custom builds. Local support.</span></div>
      </div>
      <div className="exp-comparison-divider" style={{ left: `${position}%` }} aria-hidden="true"><span>‹<b />›</span></div>
      <div className="exp-compare-labels" aria-hidden="true"><span>The build</span><span>The shop</span></div>
    </div>
    <div className="exp-comparison-control"><label htmlFor="showroom-compare">Slide from the build to the shop</label><input id="showroom-compare" type="range" min="0" max="100" value={position} onChange={event => setPosition(Number(event.target.value))} aria-valuetext={`${position}% gaming PC, ${100 - position}% showroom`} /></div>
  </section>;
}
