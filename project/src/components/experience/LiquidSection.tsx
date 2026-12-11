import { useEffect, useId, useRef } from 'react';

export default function LiquidSection({ enabled }: { enabled: boolean }) {
  const section = useRef<HTMLElement>(null);
  const displacement = useRef<SVGFEDisplacementMapElement>(null);
  const turbulence = useRef<SVGFETurbulenceElement>(null);
  const id = 'ripple-' + useId().replace(/:/g, '');
  useEffect(() => {
    if (!enabled || !section.current) { displacement.current?.setAttribute('scale', '0'); return; }
    let visible = false; let energy = 0; let frame = 0; let lastScroll = window.scrollY; let phase = 0;
    const draw = () => {
      energy *= .87; phase += .008;
      displacement.current?.setAttribute('scale', energy.toFixed(2));
      turbulence.current?.setAttribute('baseFrequency', `${.009 + Math.sin(phase) * .002} .018`);
      if (visible && energy > .18) frame = requestAnimationFrame(draw);
      else { displacement.current?.setAttribute('scale', '0'); frame = 0; }
    };
    const ripple = () => {
      const delta = Math.abs(window.scrollY - lastScroll); lastScroll = window.scrollY;
      if (!visible) return;
      energy = Math.min(54, energy + delta * .2);
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const observer = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; lastScroll = window.scrollY; if (!visible && frame) { cancelAnimationFrame(frame); frame = 0; displacement.current?.setAttribute('scale', '0'); } });
    observer.observe(section.current); window.addEventListener('scroll', ripple, { passive: true });
    return () => { observer.disconnect(); window.removeEventListener('scroll', ripple); cancelAnimationFrame(frame); displacement.current?.setAttribute('scale', '0'); };
  }, [enabled]);
  return <section ref={section} id="liquid-distortion" className="exp-liquid exp-section" aria-labelledby="liquid-title">
    <svg className="exp-filter-defs" aria-hidden="true"><defs><filter id={id} x="-15%" y="-15%" width="130%" height="130%"><feTurbulence ref={turbulence} type="fractalNoise" baseFrequency=".009 .018" numOctaves="2" result="noise" seed="8" /><feDisplacementMap ref={displacement} in="SourceGraphic" in2="noise" scale="0" xChannelSelector="R" yChannelSelector="G" /></filter></defs></svg>
    <div className="exp-liquid-art" style={{ filter: enabled ? `url(#${id})` : undefined }} aria-hidden="true"><div /><div /><div /></div>
    <div className="exp-liquid-copy"><p className="exp-eyebrow">Find your flow</p><h2 id="liquid-title">From what you have.<br />To what’s next.</h2><p>Repair it. Upgrade it. Trade it in. We’ll help you talk through the possibilities in person.</p><a className="exp-button exp-button--light" href="/services">Explore our services</a></div>
  </section>;
}
