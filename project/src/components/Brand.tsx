import { useEffect, useRef, useState } from 'react';
import { useShopMotion } from './experience/useExperienceMotion';
import logo from '../assets/upgrade.svg';
import source from '../assets/upgrade.svg?raw';
import './brand-loading.css';

export function Signature() {
  return <img className="upgrade-signature" src={logo} width="862" height="274"
    alt="Upgrade Gaming PCs + Repair" draggable={false} />;
}

// Only the checked-in, owner-supplied vector is inlined. Never use CMS markup here.
// Prefix its paint servers so two logos can appear on the same page.
export function LogoPulse({ scope }: { scope: 'welcome' | 'route' | 'sheet' | 'footer' }) {
  const vector = source.slice(source.indexOf('<svg'))
    .replace(/id="/g, 'id="' + scope + '-')
    .replace(/url\(#/g, 'url(#' + scope + '-')
    .replace('logo-title logo-description', scope + '-logo-title ' + scope + '-logo-description');
  return <div className={'logo-pulse pulse-' + scope} aria-hidden="true">
    <i/><b/><span dangerouslySetInnerHTML={{ __html: vector }} />
  </div>;
}

// Let the full mark fold into its fan and snap back the first time the footer comes into view.
export function FooterSignature() {
  const slot = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState(false);
  const enabled = useShopMotion()?.enabled;
  useEffect(() => {
    if (!enabled || !slot.current || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      setPlay(true);
    }, { threshold: .9 });
    observer.observe(slot.current);
    return () => observer.disconnect();
  }, [enabled]);

  return <div className="footer-signature" ref={slot}>
    <Signature />
    {enabled && play && <LogoPulse scope="footer" />}
  </div>;
}
