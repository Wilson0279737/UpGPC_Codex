import { ArrowRight, ChevronDown, Phone } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import ServicePhoto from '../components/ServicePhoto';
import RepairInquiry from '../components/RepairInquiry';
import { siteConfig } from '../config/site';
import { servicePages, servicePath } from '../config/services';
import services from '../content/services.json';
import './service-desk.css';

export default function ServicesPage() {
  const [params] = useSearchParams();
  return (
    <div className="studio-page studio-wrap service-desk desk-columns">
      <header className="desk-hero">
        <p className="desk-label">
          {siteConfig.city}, {siteConfig.state}
        </p>
        <h1>{services.title}</h1>
        <a className="desk-link" href={siteConfig.phoneHref}>
          <Phone size={17} aria-hidden="true" />
          Call {siteConfig.phone}
        </a>
        <ServicePhoto />
      </header>
      <RepairInquiry key={params.get('service')} />
      <details className="desk-fold desk-more">
        <summary>
          What we offer
          <ChevronDown size={19} aria-hidden="true" />
        </summary>
        <div className="desk-offers">
          {services.cards.map((service) => (
            <section key={service.title}>
              <h2>{service.title}</h2>
              <p>{service.description}</p>
              <ul>
                {service.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
              <Link to={service.ctaPath} className="desk-link">
                {service.ctaLabel}
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
            </section>
          ))}
        </div>
        <nav aria-label="Service details">
          {servicePages.map((service) => (
            <Link key={service.slug} to={servicePath(service.slug)} className="desk-link">
              {service.title}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          ))}
        </nav>
      </details>
      <div className="desk-bottom">
        <Link className="desk-link" to="/visit">
          Visit the shop
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
        <Link className="desk-link" to="/policies#repairs">
          Service terms
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
