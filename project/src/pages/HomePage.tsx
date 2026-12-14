import { ArrowRight, ArrowUpRight, ArrowLeftRight, Cpu, MapPin, Monitor, Store } from 'lucide-react';
import { useRef } from 'react';
import { Link } from 'react-router-dom';
import Hero from '../components/Hero';
import { useShopMotion } from '../components/experience/useExperienceMotion';
import ResponsiveImage from '../components/ui/ResponsiveImage';
import { inventory, formatPcPrice, productPath } from '../config/inventory';
import { siteConfig, siteContent } from '../config/site';
import './floor.css';

const shortcuts = [
  { label: 'Custom builds', to: '/services/custom-builds', icon: Cpu },
  { label: 'PC trade-ins', to: '/services/trade-ins', icon: ArrowLeftRight },
  { label: 'Visit the store', to: '/visit', icon: Store },
];

function Showroom() {
  const title = useRef<HTMLHeadingElement>(null);
  const enabled = useShopMotion()?.enabled;
  const drop = () => {
    const el = title.current;
    if (!enabled || !el || el.getAnimations({ subtree: true }).length) return;
    el.querySelectorAll('span').forEach((letter, i) => {
      // Acceleration to the baseline, then two shorter bounces at lower energy.
      letter.animate(
        [
          { transform: 'translateY(0)', easing: 'ease-out' },
          { transform: 'translateY(-.26em)', offset: 0.17, easing: 'ease-in' },
          { transform: 'translateY(0)', offset: 0.48, easing: 'ease-out' },
          { transform: 'translateY(-.105em)', offset: 0.61, easing: 'ease-in' },
          { transform: 'translateY(0)', offset: 0.76, easing: 'ease-out' },
          { transform: 'translateY(-.035em)', offset: 0.86, easing: 'ease-in' },
          { transform: 'translateY(0)' },
        ],
        { duration: 610, delay: i * 38 },
      );
    });
  };
  return (
    <section
      className="floor-visit"
      id="home-showroom"
      aria-labelledby="showroom-title"
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') drop();
      }}
      onPointerDown={drop}
      onFocus={drop}
    >
      <div className="floor-images">
        <ResponsiveImage
          src="/optimized/storefront-interior.jpg"
          alt="PCs and test stations inside the Swartz Creek showroom"
          sizes="(min-width: 800px) 42vw, 80vw"
          decoding="async"
          loading="lazy"
        />
        <ResponsiveImage
          src={siteContent.home.image}
          alt={siteContent.home.imageAlt}
          sizes="(min-width: 800px) 14vw, 28vw"
          decoding="async"
          loading="lazy"
        />
      </div>
      <div>
        <p className="studio-kicker">
          <MapPin size={17} aria-hidden="true" />
          {siteConfig.city} showroom
        </p>
        <h2 id="showroom-title" ref={title} aria-label="Come play.">
          Come{' '}
          <em aria-hidden="true">
            {[...'play.'].map((letter) => (
              <span key={letter}>{letter}</span>
            ))}
          </em>
        </h2>
        <p>Tell us what you play. Try a PC in the shop and see how it feels before you decide.</p>
        <address>{siteConfig.address}</address>
        <p>
          {siteConfig.hoursSummary} {siteConfig.hoursNote}
        </p>
        <div className="floor-buttons">
          <a
            className="studio-button"
            href={siteConfig.googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Get directions <ArrowUpRight size={18} aria-hidden="true" />
          </a>
          <a className="studio-button-secondary" href={siteConfig.phoneHref}>
            {siteConfig.phone}
          </a>
        </div>
      </div>
    </section>
  );
}

export default function HomePage() {
  const featured = [...inventory]
    .sort((a, b) => Number(a.status === 'reserved') - Number(b.status === 'reserved'))
    .slice(0, 4);
  return (
    <div className="home-page">
      <Hero />
      <div className="studio-wrap">
        <nav className="floor-nav" aria-label="Shop shortcuts">
          {shortcuts.map(({ label, to, icon: Icon }) => (
            <Link to={to} key={to}>
              <Icon aria-hidden="true" />
              {label}
              <ArrowUpRight aria-hidden="true" />
            </Link>
          ))}
        </nav>
        <section id="on-the-floor" className="floor-stock" aria-labelledby="floor-title">
          <div className="floor-top">
            <h2 id="floor-title">On the showroom floor</h2>
            <Link className="studio-inline-link" to="/products">
              Shop all PCs <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
          {featured.length ? (
            <div className="floor-list">
              {featured.map((pc) => (
                <Link key={pc.id} className="floor-item" to={productPath(pc)}>
                  <div className="floor-photo">
                    {pc.image ? (
                      <img
                        src={pc.image}
                        alt={pc.imageAlt || pc.title}
                        width="720"
                        height="960"
                        loading="lazy"
                        decoding="async"
                      />
                    ) : (
                      <Monitor size={54} aria-hidden="true" />
                    )}
                  </div>
                  <div className="floor-info">
                    <span className="floor-state" data-status={pc.status}>
                      {pc.status === 'reserved' ? 'Reserved' : 'Available'}
                    </span>
                    <h3>{pc.title}</h3>
                    <p>{[pc.cpu, pc.ram, pc.storage].filter(Boolean).join(' · ')}</p>
                    <div>
                      <strong>{formatPcPrice(pc.price)}</strong>
                      <ArrowRight size={21} aria-label="View PC" />
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p>
              {siteContent.inventory.emptyMessage}{' '}
              <a className="studio-inline-link" href={siteConfig.phoneHref}>
                Call about stock
              </a>
            </p>
          )}
          <div className="floor-end">
            <p>Call to confirm pricing and availability before you visit.</p>
            <Link to="/experience" className="studio-inline-link">
              Buying your first gaming PC? <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
        </section>
        <Showroom />
      </div>
    </div>
  );
}
