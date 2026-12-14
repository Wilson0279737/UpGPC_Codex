import { ArrowRight, ArrowUpRight, ChevronDown, Clock, Mail, MapPin, Phone } from 'lucide-react';
import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import BusinessHours from '../components/BusinessHours';
import ResponsiveImage from '../components/ui/ResponsiveImage';
import { siteConfig, siteContent } from '../config/site';
import '../components/discovery.css';
import './service-desk.css';

export default function ContactPage() {
  const [mapOpen, setMapOpen] = useState(false);
  const mapId = useId();
  return (
    <div className="studio-page studio-wrap service-desk shop-contact">
      <section className="desk-columns" aria-labelledby="contact-heading">
        <div>
          <header>
            <p className="desk-label">Contact · {siteConfig.city}, {siteConfig.state}</p>
            <h1 id="contact-heading">{siteContent.contact.title}</h1>
            <p className="desk-copy">{siteContent.contact.description}</p>
          </header>
          <div className="contact-methods">
            <a href={siteConfig.phoneHref}>
              <Phone size={20} aria-hidden="true" />
              <span><small>Call the shop</small>{siteConfig.phone}</span>
              <ArrowUpRight size={20} aria-hidden="true" />
            </a>
            <a href={siteConfig.emailHref}>
              <Mail size={20} aria-hidden="true" />
              <span><small>Email the shop</small>{siteConfig.email}</span>
              <ArrowUpRight size={20} aria-hidden="true" />
            </a>
            <a className="contact-directions" href={siteConfig.googleMapsUrl} target="_blank" rel="noopener noreferrer">
              <MapPin size={20} aria-hidden="true" />
              <span><small>Get directions</small>{siteConfig.streetAddress}<br />{siteConfig.city}, {siteConfig.state} {siteConfig.postalCode}</span>
              <ArrowUpRight size={20} aria-hidden="true" />
            </a>
          </div>
          <div className="desk-actions">
            <Link className="desk-link" to="/services/repairs#repair-inquiry">Start a repair inquiry<ArrowRight size={16} aria-hidden="true" /></Link>
            <Link className="desk-link" to="/visit">Plan your visit<ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
        </div>

        <div className="contact-location">
          <ResponsiveImage src="/optimized/hero-storefront-entry.jpg" alt="The entrance to Upgrade Gaming PCs on Miller Road" sizes="(min-width: 880px) 40vw, 100vw" loading="eager" />
          <div className="contact-hours">
            <h2><Clock size={20} aria-hidden="true" />Shop hours</h2>
            <p>{siteConfig.hoursSummary}</p>
            <details>
              <summary>View daily hours<ChevronDown size={18} aria-hidden="true" /></summary>
              <BusinessHours />
            </details>
            <button type="button" className="studio-button-secondary" aria-expanded={mapOpen} aria-controls={mapId} onClick={() => setMapOpen(open => !open)}>
              <MapPin size={17} aria-hidden="true" />{mapOpen ? 'Hide location map' : 'Show location map'}
              <ChevronDown size={18} aria-hidden="true" />
            </button>
          </div>
          <div id={mapId} hidden={!mapOpen}>
            {mapOpen && <iframe src={siteConfig.mapEmbedUrl} title="Map showing the Upgrade Gaming PCs showroom" width="100%" height="320" loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />}
          </div>
        </div>
      </section>
    </div>
  );
}
