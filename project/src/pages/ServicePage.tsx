import RepairInquiry from '../components/RepairInquiry';
import { Link, useParams } from 'react-router-dom';
import { Phone } from 'lucide-react';
import { servicePages, servicePath } from '../config/services';
import { siteConfig } from '../config/site';
import NotFoundPage from './NotFoundPage';
import '../components/discovery.css';

export default function ServicePage() {
  const { serviceSlug } = useParams();
  const service = servicePages.find(item => item.slug === serviceSlug);
  if (!service) return <NotFoundPage />;
  return <div className="studio-page studio-wrap discovery-page">
    <nav className="discovery-breadcrumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><span aria-hidden="true">/</span><Link to="/services">Services</Link><span aria-hidden="true">/</span><span aria-current="page">{service.title}</span></nav>
    <header className="discovery-intro"><p className="studio-kicker">Local help in {siteConfig.city}, Michigan</p><h1 className="studio-page-title">{service.title}</h1><p className="studio-lead">{service.description}</p></header>
    <div className="discovery-columns"><section className="discovery-panel"><h2>Talk it through with the shop.</h2><p>{service.body}</p><h3>Before you visit</h3><ul className="discovery-list">{service.steps.map(step => <li key={step}>{step}</li>)}</ul><div className="discovery-actions"><a className="discovery-button" href={siteConfig.phoneHref}><Phone size={18} aria-hidden="true" />{service.ctaLabel}</a><Link className="discovery-button secondary" to="/contact">Contact details</Link></div></section><aside className="discovery-panel"><h2>Visit {siteConfig.name}</h2><address>{siteConfig.streetAddress}<br />{siteConfig.city}, {siteConfig.state} {siteConfig.postalCode}</address><p>{siteConfig.hoursSummary} {siteConfig.hoursNote}</p><a className="discovery-text-link" href={siteConfig.googleMapsUrl} target="_blank" rel="noopener noreferrer">Get directions</a><p><Link className="discovery-text-link" to="/policies">Read warranty & service information</Link></p></aside></div>
    {service.slug === 'repairs' && <RepairInquiry />}
    <section className="discovery-panel"><h2>More ways we can help</h2><div className="discovery-links">{servicePages.filter(item => item.slug !== service.slug).map(item => <Link key={item.slug} to={servicePath(item.slug)}>{item.title}</Link>)}<Link to="/products">Shop current PCs</Link></div></section>
  </div>;
}
