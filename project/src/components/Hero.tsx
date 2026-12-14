import { ArrowDown, ArrowRight, MapPin, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';
import { siteConfig, siteContent } from '../config/site';
import Rig from './Rig';
import { useShopMotion } from './experience/useExperienceMotion';
import type { PointerEvent } from 'react';
import './home-hero.css';

// Keep the link itself stationary, even on a quick release near an edge.
function magnet(event: PointerEvent<HTMLAnchorElement>, active: boolean) {
  const el = event.currentTarget;
  if (!active) {
    el.style.removeProperty('--mx');
    el.style.removeProperty('--my');
    return;
  }
  const r = el.getBoundingClientRect();
  el.style.setProperty('--mx', ((event.clientX - r.left) / r.width - 0.5) * 13 + 'px');
  el.style.setProperty('--my', ((event.clientY - r.top) / r.height - 0.5) * 7 + 'px');
}

export default function Hero() {
  const motion = useShopMotion();
  const { title, description } = siteContent.home;
  const split = title === 'Play before you pay.';
  return (
    <section className="hero-main" id="home" aria-labelledby="home-title">
      <div className="hero-grid studio-wrap">
        <div className="hero-copy">
          <Link className="hero-location" to="/visit">
            <MapPin size={16} aria-hidden="true" />
            {siteConfig.city}, {siteConfig.state}
          </Link>
          <h1 id="home-title">
            {split ? (
              <>
                Play before <span>you pay.</span>
              </>
            ) : (
              title
            )}
          </h1>
          <p>{description}</p>
          <div className="hero-actions">
            <Link
              to="/products"
              className="hero-shop studio-button"
              onPointerMove={(e) => magnet(e, Boolean(motion?.enabled))}
              onPointerDown={(e) => magnet(e, Boolean(motion?.enabled))}
              onPointerLeave={(e) => magnet(e, false)}
              onPointerCancel={(e) => magnet(e, false)}
              onBlur={(e) => e.currentTarget.removeAttribute('style')}
            >
              <span>
                Shop PCs <ArrowRight size={21} aria-hidden="true" />
              </span>
            </Link>
            <Link to="/services" className="hero-service studio-button-secondary">
              <Wrench size={18} aria-hidden="true" />
              Repairs &amp; upgrades
            </Link>
          </div>
          <a className="hero-scroll" href="#on-the-floor">
            <ArrowDown size={19} aria-hidden="true" />
            Browse current stock
          </a>
        </div>
        <Rig hero />
      </div>
    </section>
  );
}
