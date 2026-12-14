import { Link, useParams } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Mail, MapPin, Phone } from 'lucide-react';
import RepairInquiry from '../components/RepairInquiry';
import ResponsiveImage from '../components/ui/ResponsiveImage';
import { servicePages, servicePath } from '../config/services';
import { siteConfig } from '../config/site';
import NotFoundPage from './NotFoundPage';
import '../components/discovery.css';
import './service-desk.css';

export default function ServicePage() {
  const { serviceSlug } = useParams();
  const service = servicePages.find(item => item.slug === serviceSlug);
  if (!service) return <NotFoundPage />;
  const repair = service.slug === 'repairs';
  const email = siteConfig.emailHref + '?subject=' + encodeURIComponent(service.title);

  return (
    <div className="studio-page studio-wrap service-desk">
      <nav className="discovery-breadcrumbs" aria-label="Breadcrumb">
        <Link to="/">Home</Link><span aria-hidden="true">/</span><Link to="/services">Services</Link>
        <span aria-hidden="true">/</span><span aria-current="page">{service.title}</span>
      </nav>
      <div className="desk-columns">
        <div>
          <header>
            <p className="desk-label">Service desk · {siteConfig.city}, {siteConfig.state}</p>
            <h1>{service.title}</h1>
            <p className="desk-copy">{service.description}</p>
            <div className="desk-actions">
              <a className="studio-button" href={siteConfig.phoneHref}><Phone size={17} aria-hidden="true" />{service.ctaLabel}</a>
              <a className="studio-button-secondary" href={repair ? '#repair-inquiry' : email}>
                <Mail size={18} aria-hidden="true" />{repair ? 'Start a repair inquiry' : 'Email the shop'}
              </a>
            </div>
          </header>
          <section className="service-checklist">
            <h2>Before you visit</h2>
            <p>{service.body}</p>
            <ol>{service.steps.map(step => <li key={step}>{step}</li>)}</ol>
            <Link className="desk-link" to="/policies">Warranty and service information<ArrowRight size={16} aria-hidden="true" /></Link>
          </section>
        </div>
        <aside className="service-location">
          <ResponsiveImage src="/optimized/hero-storefront-dusk.jpg" sizes="(min-width: 880px) 34vw, 100vw" alt="Upgrade Gaming PCs on Miller Road at dusk" />
          <div>
            <h2><MapPin size={19} aria-hidden="true" />Visit the shop</h2>
            <address>{siteConfig.streetAddress}<br />{siteConfig.city}, {siteConfig.state} {siteConfig.postalCode}</address>
            <p>{siteConfig.hoursSummary} {siteConfig.hoursNote}</p>
            <div className="desk-actions">
              <a className="desk-link" href={siteConfig.googleMapsUrl} target="_blank" rel="noopener noreferrer">Get directions<ArrowUpRight size={16} aria-hidden="true" /></a>
              <Link className="desk-link" to="/contact">Contact details<ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
          </div>
        </aside>
      </div>
      {repair && <RepairInquiry />}
      <nav className="service-more" aria-label="Other services and shopping">
        {servicePages.filter(item => item.slug !== service.slug).map(item => (
          <Link key={item.slug} className="desk-link" to={servicePath(item.slug)}>{item.title}<ArrowRight size={16} aria-hidden="true" /></Link>
        ))}
        <Link className="desk-link" to="/products">Shop current PCs<ArrowRight size={16} aria-hidden="true" /></Link>
      </nav>
    </div>
  );
}
