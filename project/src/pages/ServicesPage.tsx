import { ArrowRight, ArrowUpRight, ChevronDown, Cpu, Mail, Monitor, Phone, RefreshCw, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';
import ServicePhoto from '../components/ServicePhoto';
import RepairInquiry from '../components/RepairInquiry';
import { siteConfig } from '../config/site';
import { servicePages, servicePath } from '../config/services';
import services from '../content/services.json';
import './service-desk.css';

const icons: Record<string, typeof Wrench> = { repairs: Wrench, upgrades: Cpu, 'trade-ins': RefreshCw, 'custom-builds': Monitor };

export default function ServicesPage() {
  return (
    <div className="studio-page studio-wrap service-desk">
      <header className="desk-hero">
        <div>
          <p className="desk-label">Service desk · {siteConfig.city}, {siteConfig.state}</p>
          <h1>{services.title}</h1>
          <p className="desk-copy">{services.description}</p>
          <div className="desk-actions">
            <a className="studio-button" href="#repair-inquiry"><Mail size={18} aria-hidden="true" />Start a repair inquiry</a>
            <a className="studio-button-secondary" href={siteConfig.phoneHref}><Phone size={17} aria-hidden="true" />{siteConfig.phone}</a>
          </div>
        </div>
        <ServicePhoto />
      </header>

      <nav className="service-paths" aria-label="Explore services">
        {servicePages.map(service => {
          const Icon = icons[service.slug] ?? Monitor;
          return (
            <Link key={service.slug} to={servicePath(service.slug)}>
              <Icon className="service-glyph" size={23} strokeWidth={1.6} aria-hidden="true" />
              <span>{service.title}</span><ArrowUpRight size={20} aria-hidden="true" />
            </Link>
          );
        })}
      </nav>

      <RepairInquiry />

      <section className="service-highlights" aria-label="More about our services">
        {services.cards.map(service => {
          const Icon = service.icon === 'repair' ? Wrench : Monitor;
          return (
            <details key={service.title}>
              <summary><Icon size={21} aria-hidden="true" />{service.title}<ChevronDown size={20} aria-hidden="true" /></summary>
              <p>{service.description}</p>
              <ul>{service.points.map(point => <li key={point}>{point}</li>)}</ul>
              <Link to={service.ctaPath} className="desk-link">{service.ctaLabel}<ArrowRight size={17} aria-hidden="true" /></Link>
            </details>
          );
        })}
      </section>
    </div>
  );
}
