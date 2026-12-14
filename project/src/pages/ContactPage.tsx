import { ArrowRight, ArrowUpRight, ChevronDown, Mail, MapPin, Phone } from 'lucide-react';
import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import BusinessHours from '../components/BusinessHours';
import ResponsiveImage from '../components/ui/ResponsiveImage';
import { siteConfig, siteContent } from '../config/site';
import './service-desk.css';

export default function ContactPage() {
  const [mapOpen, setMapOpen] = useState(false);
  const mapId = useId();
  return (
    <div className="studio-page studio-wrap service-desk shop-contact desk-columns">
      <section className="contact-methods" aria-labelledby="contact-heading">
        <p className="desk-label">
          {siteConfig.city}, {siteConfig.state}
        </p>
        <h1 id="contact-heading">{siteContent.contact.title}</h1>
        <a className="studio-button" href={siteConfig.phoneHref}>
          <Phone size={18} aria-hidden="true" />
          Call {siteConfig.phone}
        </a>
        <a href={siteConfig.emailHref} className="contact-line">
          <Mail size={20} aria-hidden="true" />
          <span>
            <small>Email the shop</small>
            {siteConfig.email}
          </span>
          <ArrowUpRight size={20} aria-hidden="true" />
        </a>
        <a
          className="contact-line contact-directions"
          href={siteConfig.googleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          <MapPin size={20} aria-hidden="true" />
          <span>
            <small>Get directions</small>
            {siteConfig.address}
          </span>
          <ArrowUpRight size={20} aria-hidden="true" />
        </a>
        <div className="desk-bottom">
          <Link className="desk-link" to="/visit">
            Plan your visit
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <Link className="desk-link" to="/services/repairs#repair-inquiry">
            Start a repair inquiry
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <div className="contact-location">
        <ResponsiveImage
          src="/optimized/hero-storefront-entry.jpg"
          alt="The entrance to Upgrade Gaming PCs on Miller Road"
          sizes="(min-width: 880px) 45vw, 100vw"
          loading="eager"
        />
        <p className="desk-copy">{siteConfig.hoursSummary}</p>
        <details className="desk-fold">
          <summary>
            Daily hours
            <ChevronDown size={18} aria-hidden="true" />
          </summary>
          <BusinessHours />
        </details>
        <button
          type="button"
          className="desk-link"
          aria-expanded={mapOpen}
          aria-controls={mapId}
          onClick={() => setMapOpen((open) => !open)}
        >
          <MapPin size={17} aria-hidden="true" />
          {mapOpen ? 'Hide location map' : 'Show location map'}
        </button>
        <div id={mapId} hidden={!mapOpen}>
          {mapOpen && (
            <iframe
              src={siteConfig.mapEmbedUrl}
              title="Map showing the Upgrade Gaming PCs showroom"
              width="100%"
              height="320"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          )}
        </div>
      </div>
    </div>
  );
}
