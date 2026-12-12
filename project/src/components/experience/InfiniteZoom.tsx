import { useRef, useState } from 'react';
import { clamp, useSceneProgress } from './useExperienceMotion';
const scenes = [
  { label: 'The build', title: 'Start with the whole picture.', image: '/optimized/responsive/hero-products-glamor-975.webp', alt: 'A complete gaming PC in the showroom' },
  { label: 'The details', title: 'Get closer to the details.', image: '/optimized/responsive/home-hero-1280.webp', alt: 'Inside a gaming PC with illuminated components' },
  { label: 'The shop', title: 'Then see it for yourself.', image: '/optimized/responsive/storefront-interior-1280.webp', alt: 'The Upgrade Gaming PCs showroom in Swartz Creek' },
];
export default function InfiniteZoom({ enabled }: { enabled: boolean }) {
  const section = useRef<HTMLElement>(null);
  const [progress, setProgress] = useState(0);
  useSceneProgress(section, enabled, value => setProgress(clamp((value - .12) / .62)));
  return <section ref={section} id="infinite-zoom" className={`exp-section exp-zoom-section ${enabled ? 'is-moving' : ''}`} aria-labelledby="zoom-title">
    <div className="exp-zoom-sticky"><div className="exp-section-head"><div><p className="exp-eyebrow">There’s always more to see</p><h2 id="zoom-title">A closer look. Then another.</h2></div><p>Scroll from the system to the details to the place you can try it.</p></div>
      <div className="exp-zoom-window" aria-label="Three nested views: a gaming PC, its components, and the showroom">
        {scenes.map((scene, index) => {
          const phase = enabled ? progress * 2.6 - index : index === Math.min(2, Math.floor(progress * 2.6)) ? 0 : -2;
          const scale = 4 ** phase;
          const visible = phase <= 1.2 && phase > -2;
          return <div key={scene.label} className="exp-zoom-frame" style={{ transform: `scale(${scale})`, opacity: visible ? clamp(1 - Math.max(0, phase - .85) * 3) : 0, zIndex: index + 1 }} aria-hidden={index !== Math.min(2, Math.floor(progress * 2.6))}>
            <img src={scene.image} alt={scene.alt} width="1600" height="1200" loading="lazy" /><div className="exp-zoom-shade" /><div className="exp-zoom-caption"><span>{scene.label}</span><strong>{scene.title}</strong></div>
            {index < 2 && <div className="exp-zoom-door" aria-hidden="true"><img src={scenes[index + 1].image} alt="" loading="lazy" width="640" height="480" /><span>Look closer</span></div>}
          </div>;
        })}
      </div>
      <div className="exp-zoom-controls" aria-label="Choose a view">{scenes.map((scene, index) => <button type="button" key={scene.label} className="exp-small-button" aria-pressed={Math.min(2, Math.floor(progress * 2.6)) === index} onClick={() => setProgress(index / 2.6)}>{scene.label}</button>)}<a href="#split-flap" className="exp-text-link">Continue to the next section</a></div>
    </div>
  </section>;
}
