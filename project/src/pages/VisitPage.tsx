import { useRef, useState, type CSSProperties } from 'react';
import { ArrowUpRight, Clock3, Mail, MapPin, Plus, RotateCcw } from 'lucide-react';
import StoreDirections from '../components/StoreDirections';
import { siteConfig } from '../config/site';
import { useShopMotion } from '../components/experience/useExperienceMotion';
import ResponsiveImage from '../components/ui/ResponsiveImage';
import './shop-story.css';

// Focal points refer to the center-cropped 4:3 frames, including on phones.
const views = [
  { name: 'At the storefront', label: 'Storefront', action: 'Step inside', src: '/optimized/hero-storefront-dusk.jpg',
    caption: 'Look for the Upgrade sign on Miller Road.',
    alt: 'The illuminated Upgrade Gaming PCs storefront on Miller Road', x: 47.5, y: 62 },
  { name: 'Inside the showroom', label: 'Showroom', action: 'See a build', src: '/optimized/storefront-interior.jpg',
    caption: 'Try a gaming PC here before you buy.',
    alt: 'Inside the shop, with the counter and PCs on display', x: 23, y: 34 },
  { name: 'A closer look at a build', label: 'Build', action: 'Back outside', src: '/optimized/home-hero.jpg',
    caption: 'Showroom example. Current inventory may differ.',
    alt: 'Close-up of a graphics card and illuminated cooling system in a showroom PC', x: 47, y: 74 }
];

function ShowroomViews() {
  const enabled = useShopMotion()?.enabled;
  const photo = useRef<HTMLDivElement>(null);
  const start = useRef<number | null>(null);
  const [index, setIndex] = useState(0);
  const [previous, setPrevious] = useState<{ url: string; index: number } | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState(false);
  const view = views[index];
  const origin = previous ? views[previous.index] : view;

  function select(next: number) {
    if (index === next && !error) return;
    const current = photo.current?.querySelector('img');
    if (current?.naturalWidth) setPrevious({ url: current.currentSrc, index });
    setWaiting(true);
    setError(false);
    setIndex(next);
  }

  return <section id="infinite-zoom" className="story-tour" aria-label="Showroom photo tour">
    <div ref={photo} className={'story-frame tour-scene' + (waiting ? ' is-waiting' : previous && enabled ? ' is-entering' : '')}
      style={{ '--gate-x': origin.x + '%', '--gate-y': origin.y + '%' } as CSSProperties}
      onPointerDown={event => { start.current = event.clientX; }}
      onPointerCancel={() => { start.current = null; }}
      onPointerUp={event => {
        const distance = event.clientX - (start.current ?? event.clientX);
        start.current = null;
        if (Math.abs(distance) > 48) select((index + (distance < 0 ? 1 : views.length - 1)) % views.length);
      }}>
      {previous && <div className="tour-previous" aria-hidden="true" style={{ backgroundImage: 'url("' + previous.url + '")' }} />}
      <ResponsiveImage key={view.src} src={view.src} className={index === 0 ? 'discovery-visit-photo' : ''}
        alt={view.alt} sizes="(min-width: 1600px) 750px, (min-width: 900px) 48vw, 92vw" fetchPriority="high"
        onLoad={() => { setWaiting(false); if (!enabled) setPrevious(null); }}
        onAnimationEnd={() => setPrevious(null)}
        onError={() => {
          if (previous) setIndex(previous.index);
          setWaiting(false);
          setPrevious(null);
          setError(true);
        }} draggable={false} />
      <button className="tour-hotspot" type="button"
        style={{ left: view.x + '%', top: view.y + '%' }}
        onClick={() => select((index + 1) % views.length)}
        onPointerDown={event => event.stopPropagation()}>
        {index === views.length - 1 ? <RotateCcw size={19} aria-hidden="true" /> : <Plus size={22} aria-hidden="true" />}
        <span>{view.action}</span>
      </button>
    </div>
    <div className="tour-nav" role="group" aria-label="Choose a showroom photo">
      {views.map((item, position) => <button key={item.src} type="button" aria-pressed={position === index}
        aria-label={item.name} onClick={() => select(position)}>{item.label}</button>)}
    </div>
    <p className="tour-caption" aria-live="polite">{error ? 'Couldn’t load that photo. Please try again.'
      : waiting ? 'Opening photo…' : view.caption}</p>
  </section>;
}

export default function VisitPage() {
  return <div className="studio-page studio-wrap shop-story">
    <div className="story-row story-visit">
      <div>
        <p className="studio-kicker">Swartz Creek, MI</p>
        <h1 className="studio-page-title">Visit the shop.</h1>
        <address>
          <MapPin size={20} aria-hidden="true" />
          <div>{siteConfig.streetAddress}<br />{siteConfig.city}, {siteConfig.state} {siteConfig.postalCode}</div>
        </address>
        <div className="visit-hours">
          <Clock3 size={20} aria-hidden="true" />
          <div>
            {siteConfig.hoursSummary.split('; ').map(line => <p key={line}>{line}</p>)}
            <a href={siteConfig.googleMapsUrl} target="_blank" rel="noopener noreferrer">Check hours on Google Maps <ArrowUpRight size={15} aria-hidden="true" /></a>
          </div>
        </div>
        <a className="shop-email" href={siteConfig.emailHref}><Mail size={20} aria-hidden="true" /> {siteConfig.email}</a>
        <StoreDirections />
      </div>
      <ShowroomViews />
    </div>
  </div>;
}
