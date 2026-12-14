import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ChevronDown, Phone } from 'lucide-react';
import RepairInquiry from '../components/RepairInquiry';
import { servicePages } from '../config/services';
import { siteConfig } from '../config/site';
import NotFoundPage from './NotFoundPage';
import './service-desk.css';

export default function ServicePage() {
  const { serviceSlug } = useParams();
  const service = servicePages.find((item) => item.slug === serviceSlug);
  if (!service) return <NotFoundPage />;

  return (
    <div className="studio-page studio-wrap service-desk desk-columns">
      <header className="desk-detail">
        <Link className="desk-link" to="/services">
          <ArrowLeft size={16} aria-hidden="true" />
          All services
        </Link>
        <h1>{service.title}</h1>
        <p className="desk-copy">{service.description}</p>
        <a className="desk-link" href={siteConfig.phoneHref}>
          <Phone size={17} aria-hidden="true" />
          {service.ctaLabel} · {siteConfig.phone}
        </a>
      </header>
      <RepairInquiry key={service.slug} service={service.slug} />
      <details className="desk-fold desk-more">
        <summary>
          Before you visit
          <ChevronDown size={19} aria-hidden="true" />
        </summary>
        <p>{service.body}</p>
        <ol>
          {service.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </details>
      <div className="desk-bottom">
        <Link className="desk-link" to="/visit">
          Visit the shop
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
        <Link className="desk-link" to="/policies">
          Service terms
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
