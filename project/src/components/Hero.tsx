import ResponsiveImage from './ui/ResponsiveImage';
import { siteConfig, siteContent } from '../config/site';
import { MapPin, ShoppingBag, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';
import './home-hero.css';
import ActionLink from './ui/ActionLink';

type HeroProps = {
  compactTop?: boolean;
  showAddressCard?: boolean;
};

const Hero = ({ compactTop = false, showAddressCard = true }: HeroProps) => {
  return (
    <section
      id="home"
      className={`relative overflow-hidden pb-14 sm:pb-20 ${compactTop ? 'pt-5 sm:pt-8' : 'pt-24 sm:pt-28'}`}
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="hero-banner agency-hero home-hero relative mx-auto w-full overflow-hidden">
          <ResponsiveImage
            src={siteContent.home.image}
            sizes="(min-width: 1152px) 1024px, calc(100vw - 32px)"
            alt={siteContent.home.imageAlt}
            className="home-hero-photo absolute inset-0 h-full w-full object-cover object-center"
            loading="eager"
            fetchPriority="high"
            decoding="async"
          />
          <div className="home-hero-shade" aria-hidden="true" />

          <div className="home-hero-grid">
            <div className="home-hero-copy">
              <p className="agency-kicker">Gaming PCs · repairs · Swartz Creek, MI</p>
              <h1 className="home-hero-title">{siteContent.home.title}</h1>
              <p className="home-hero-description">
                {siteContent.home.description}
              </p>

              <div className="home-hero-actions">
                <ActionLink to="/products" className="w-full sm:w-auto">
                  <ShoppingBag className="h-5 w-5" />
                  <span>Shop PCs</span>
                </ActionLink>
                <ActionLink to="/services" variant="secondary" className="w-full sm:w-auto">
                  <Wrench className="h-5 w-5" />
                  <span>Repairs & upgrades</span>
                </ActionLink>
              </div>
              <div className="agency-hero-links"><Link className="agency-link" to="/experience">Buying your first gaming PC?</Link><Link className="agency-link" to="/visit">Plan an in-store test</Link></div>
            </div>
            <div className="home-logo-stage" aria-label="Upgrade Gaming PCs brand">
              <div className="home-logo-halo" aria-hidden="true" />
              <svg className="home-logo-circuit" viewBox="0 0 480 300" fill="none" aria-hidden="true">
                <circle cx="240" cy="150" r="132" className="home-logo-orbit" stroke="currentColor" strokeDasharray="3 9" />
                <circle cx="240" cy="150" r="106" stroke="currentColor" opacity=".3" />
                <path d="M12 75H83L112 104H172M12 225H83L112 196H172M468 75H397L368 104H308M468 225H397L368 196H308M240 12V55M240 245V288" className="home-logo-traces" stroke="currentColor" strokeWidth="1.5" />
                <path d="M16 55V75H36M464 55V75H444M16 245V225H36M464 245V225H444" stroke="currentColor" strokeWidth="2" />
                <g fill="currentColor"><circle cx="12" cy="75" r="3" /><circle cx="468" cy="75" r="3" /><circle cx="12" cy="225" r="3" /><circle cx="468" cy="225" r="3" /><circle cx="240" cy="12" r="2" /><circle cx="240" cy="288" r="2" /></g>
              </svg>
              <div className="home-logo-sign">
                <div className="home-logo-plate">
                  <ResponsiveImage src="/ChatGPT Image Jun 9, 2025, 12_57_49 PM.png" alt="Upgrade Gaming PCs LLC" sizes="(min-width: 1024px) 368px, (min-width: 768px) 300px, 82vw" loading="eager" decoding="async" className="home-logo-image" />
                  <span className="home-logo-sweep" aria-hidden="true" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {showAddressCard && (
          <div className="hero-address mx-auto mt-6 max-w-2xl rounded-[1.35rem] border border-purple-300/30 bg-purple-800/30 p-5 sm:mt-8 sm:p-6">
            <div className="flex items-start gap-3">
              <MapPin className="mt-1 h-6 w-6 flex-shrink-0 text-purple-300" />
              <div>
                <a href={siteConfig.googleMapsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-base font-semibold text-white underline decoration-purple-300/60 underline-offset-4 hover:decoration-white sm:text-lg">{siteConfig.address}</a>
                <p className="mt-1 text-sm text-purple-100">{siteConfig.hoursSummary} {siteConfig.hoursNote}</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

export default Hero;
