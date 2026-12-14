import { ArrowUp, ArrowUpRight, MapPin, Phone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { siteConfig } from '../config/site';
import { servicePages, servicePath } from '../config/services';
import { focusContent, usePageNavigation } from '../lib/navigation';
import { MotionPreference } from './ShopEffects';
import { Signature } from './Header';

const shopping = [
  { to: '/products', label: 'Shop PCs' },
  { to: '/experience', label: 'PC buying guide' },
  { to: '/about', label: 'Our story' },
  { to: '/policies', label: 'Warranty & service info' },
];
const services = servicePages.map(service => ({ to: servicePath(service.slug), label: service.title }));

export default function Footer() {
  const navigateToPage = usePageNavigation();
  return <footer className="shop-footer">
    <div className="footer-wrap">
      <div className="footer-top">
        <Link to="/" className="mast-home" aria-label="Upgrade Gaming PCs home" onClick={event => navigateToPage(event, '/')}>
          <Signature />
        </Link>
        <a href="#main-content" className="footer-up" onClick={event => {
          if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
          event.preventDefault();
          window.scrollTo({ top: 0, left: 0 });
          focusContent(document.getElementById('main-content'));
        }}>Back to top<ArrowUp size={16} aria-hidden="true" /></a>
      </div>
      <nav id="footer-navigation" aria-label="Footer navigation">
        <div className="footer-store">
          <h2>Visit the shop</h2>
          <a href={siteConfig.googleMapsUrl} target="_blank" rel="noopener noreferrer">
            <MapPin size={17} aria-hidden="true" /><span>{siteConfig.streetAddress}<br />{siteConfig.city}, {siteConfig.state} {siteConfig.postalCode}</span>
          </a>
          <a href={siteConfig.phoneHref}><Phone size={16} aria-hidden="true" />{siteConfig.phone}</a>
          <p>{siteConfig.hoursSummary} {siteConfig.hoursNote}</p>
        </div>
        <div>
          <h2>Shop</h2>
          {shopping.map(({ to, label }) => <Link key={to} to={to} onClick={event => navigateToPage(event, to)}>{label}</Link>)}
        </div>
        <div>
          <h2><Link to="/services" onClick={event => navigateToPage(event, '/services')}>Services<ArrowUpRight size={14} aria-hidden="true" /></Link></h2>
          {services.map(({ to, label }) => <Link key={to} to={to} onClick={event => navigateToPage(event, to)}>{label}</Link>)}
        </div>
        <div>
          <h2>Connect</h2>
          <Link to="/contact" onClick={event => navigateToPage(event, '/contact')}>Contact us</Link>
          <Link to="/visit" onClick={event => navigateToPage(event, '/visit')}>Hours & directions</Link>
          <a href={siteConfig.facebookUrl} target="_blank" rel="noopener noreferrer">Facebook<ArrowUpRight size={14} aria-hidden="true" /></a>
          <a href={siteConfig.marketplaceUrl} target="_blank" rel="noopener noreferrer">Marketplace<ArrowUpRight size={14} aria-hidden="true" /></a>
        </div>
      </nav>
      <div className="footer-base">
        <span>© {new Date().getFullYear()} {siteConfig.name}</span>
        <a href="/admin/">Owner workspace</a>
        <MotionPreference />
      </div>
    </div>
  </footer>;
}
