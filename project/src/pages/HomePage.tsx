import { ArrowRight, Monitor, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';
import BuyerGuide, { BudgetLinks } from '../components/BuyerGuide';
import Hero from '../components/Hero';
import ActionLink from '../components/ui/ActionLink';
import { insetPanelClass } from '../components/ui/siteStyles';
import { inventory, formatPcPrice, productPath } from '../config/inventory';
import { siteConfig, siteContent } from '../config/site';
import { servicePages, servicePath } from '../config/services';
import '../components/discovery.css';

export default function HomePage() {
  const featured = [...inventory].sort((a, b) => Number(a.status === 'reserved') - Number(b.status === 'reserved')).slice(0, 3);
  return <div className="home-page">
    <Hero />
    <section id="on-the-floor" className="studio-wrap classic-stock" aria-labelledby="floor-title">
      <div className="studio-section-heading">
        <div><p className="home-stock-kicker">05 / On the showroom floor</p><h2 id="floor-title" className="home-stock-title">Find your next PC.</h2></div>
        <ActionLink to="/products" variant="secondary">Shop all PCs<ArrowRight size={18} aria-hidden="true" /></ActionLink>
      </div>
      <BudgetLinks />
      {featured.length ? <div className="studio-featured-grid">{featured.map(pc => <Link key={pc.id} className="studio-featured-pc" to={productPath(pc)}>
        <div className="studio-featured-photo">{pc.image ? <img src={pc.image} alt={pc.imageAlt || pc.title} width="720" height="960" loading="lazy" decoding="async" /> : <Monitor size={60} aria-hidden="true" />}<span className={`studio-stock-label ${pc.status === 'reserved' ? 'is-reserved' : ''}`}>{pc.status === 'reserved' ? 'Reserved' : 'Available'}</span></div>
        <div className="studio-featured-copy"><p>{pc.gpu || (pc.formFactor === 'laptop' ? 'Laptop' : 'Desktop PC')}</p><h3>{pc.title}</h3><dl className="home-pc-specs">{[['Processor',pc.cpu],['Graphics',pc.gpu],['Memory',pc.ram],['Storage',pc.storage]].filter(([,value])=>Boolean(value)).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><div><strong>{formatPcPrice(pc.price)}</strong><span>View PC<ArrowRight size={16} aria-hidden="true" /></span></div></div>
      </Link>)}</div> : <div className={insetPanelClass}><h3 className="text-xl font-semibold">Let’s find your next setup.</h3><p className="mt-3 text-purple-100">{siteContent.inventory.emptyMessage}</p><ActionLink href={siteConfig.phoneHref} className="mt-5">Call about current PCs</ActionLink></div>}
      <p className="studio-fineprint">Prices and availability can change. Contact the shop before making the trip.</p>
      <div className={`${insetPanelClass} classic-service`}>
        <div className="flex items-start gap-4"><Wrench className="mt-1 h-6 w-6 shrink-0 text-purple-300" aria-hidden="true" /><div><h2 className="text-xl font-semibold sm:text-2xl">Already have a PC?</h2><p className="mt-2 text-purple-100">Get help with repairs, upgrades, or trading in your current setup.</p></div></div>
        <ActionLink to="/services/repairs" variant="secondary">Computer repair<ArrowRight size={18} aria-hidden="true" /></ActionLink>
      </div>
      <BuyerGuide compact />
      <section className="discovery-panel home-discovery-panel" aria-labelledby="local-help-title"><p className="studio-kicker">Buy · build · repair · trade in</p><h2 id="local-help-title">A real PC shop in {siteConfig.city}.</h2><p>{siteConfig.name} sells gaming PCs, builds custom systems, repairs and upgrades computers, and accepts trade-ins. Visit us at {siteConfig.address} and try a gaming PC before purchasing.</p><div className="discovery-links">{servicePages.map(service => <Link key={service.slug} to={servicePath(service.slug)}>{service.title}</Link>)}</div><div className="discovery-actions"><Link className="discovery-button" to="/experience">PC buying guide</Link><Link className="discovery-text-link" to="/visit">Hours & directions</Link><Link className="discovery-text-link" to="/policies">Warranty & service information</Link></div></section>
    </section>
  </div>;
}
