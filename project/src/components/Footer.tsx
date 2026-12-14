import { ArrowUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { siteConfig } from '../config/site';
import { focusContent } from '../lib/navigation';
import { MotionPreference } from './ShopEffects';
import { FooterSignature } from './Brand';

export default function Footer() {
  return <footer className="shop-footer">
    <div className="footer-wrap">
      <div className="footer-bar">
        <Link className="mast-home" aria-label="Upgrade Gaming PCs home" to="/"><FooterSignature /></Link>
        <address>
          <a href={siteConfig.googleMapsUrl} target="_blank" rel="noopener noreferrer">{siteConfig.address}</a>
          <a href={siteConfig.phoneHref}>{siteConfig.phone}</a>
        </address>
        <nav id="footer-navigation" aria-label="Footer navigation">
          <Link to="/products">Shop PCs</Link>
          <Link to="/services">Repairs</Link>
          <Link to="/visit">Visit us</Link>
          <a href={siteConfig.emailHref}>Email us</a>
        </nav>
      </div>
      <div className="footer-base">
        <span>© {new Date().getFullYear()} {siteConfig.name}</span>
        <Link to="/about">Our story</Link>
        <Link to="/policies">Policies</Link>
        <a href="/admin/">Owner workspace</a>
        <MotionPreference />
        <a className="footer-up" href="#main-content" onClick={e => {
          if(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          window.scrollTo(0, 0);
          focusContent(document.getElementById('main-content'));
        }}>Back to top <ArrowUp size={16} aria-hidden="true"/></a>
      </div>
    </div>
  </footer>;
}
