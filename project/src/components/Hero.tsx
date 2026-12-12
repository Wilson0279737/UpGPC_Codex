import { ArrowDown, ArrowRight, MapPin, ShoppingBag, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';
import { siteConfig, siteContent } from '../config/site';
import ResponsiveImage from './ui/ResponsiveImage';
import './home-hero.css';

const circuitPaths = [
  'M0 72H106L162 128H223L258 163',
  'M0 98H94L150 154H211',
  'M0 438H110L163 385H222L258 349',
  'M0 464H100L154 410H203',
  'M640 72H534L478 128H417L382 163',
  'M640 98H546L490 154H429',
  'M640 438H530L477 385H418L382 349',
  'M640 464H540L486 410H437',
  'M320 0V78L292 106V143',
  'M320 520V443L348 415V377',
  'M76 0V30L107 61H144',
  'M564 520V490L533 459H496',
];

function MachineArtwork() {
  return <div className="home-machine-stage" aria-label="Upgrade Gaming PCs illuminated brand">
    <div className="machine-hardware">
      <ResponsiveImage src={siteContent.home.image} alt="" sizes="(min-width: 1200px) 660px, (min-width: 900px) 50vw, 100vw" className="machine-hardware-photo" loading="eager" decoding="async" fetchPriority="high" />
    </div>
    <div className="machine-hardware-shade" aria-hidden="true"/>
    <div className="machine-board" aria-hidden="true"/>
    <div className="machine-halo" aria-hidden="true"/>
    <svg className="machine-circuit" viewBox="0 0 640 520" preserveAspectRatio="xMidYMid slice" fill="none" aria-hidden="true">
      <g className="machine-circuit-base" stroke="currentColor" strokeWidth="1.2">
        {circuitPaths.map(path=><path key={path} d={path}/>)}
        <path d="M42 42H169L204 77M598 42H471L436 77M42 478H169L204 443M598 478H471L436 443"/>
        <rect x="113" y="113" width="414" height="294" rx="6" strokeDasharray="3 11"/>
        <circle cx="320" cy="260" r="179" strokeDasharray="1 9"/>
        <circle cx="320" cy="260" r="164" opacity=".5"/>
      </g>
      <g className="machine-circuit-live" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        {circuitPaths.map(path=><path key={path} d={path} pathLength="1"/>)}
      </g>
      <g className="machine-nodes" fill="currentColor">
        {[[106,72],[162,128],[110,438],[163,385],[534,72],[478,128],[530,438],[477,385],[320,78],[320,443]].map(([x,y])=><circle key={x+':'+y} cx={x} cy={y} r="3"/>)}
      </g>
    </svg>
    <div className="machine-logo-assembly">
      <div className="machine-logo-edge" aria-hidden="true"/>
      <div className="home-logo-sign">
        <div className="machine-logo-inner">
          <span className="machine-fastener top-left" aria-hidden="true"/><span className="machine-fastener top-right" aria-hidden="true"/>
          <span className="machine-fastener bottom-left" aria-hidden="true"/><span className="machine-fastener bottom-right" aria-hidden="true"/>
          <ResponsiveImage src="/ChatGPT Image Jun 9, 2025, 12_57_49 PM.png" alt="Upgrade Gaming PCs LLC" sizes="(min-width: 1200px) 460px, (min-width: 900px) 42vw, 82vw" loading="eager" decoding="async" className="home-logo-image" />
          <span className="machine-logo-sweep" aria-hidden="true"/>
        </div>
      </div>
      <span className="machine-logo-caption" aria-hidden="true">SWARTZ CREEK <span/> MICHIGAN</span>
    </div>
    <div className="machine-frame" aria-hidden="true"><span/><span/><span/><span/></div>
  </div>;
}

export default function Hero(){
  return <section id="home" className="home-machine" aria-labelledby="home-title">
    <div className="home-machine-grid">
      <div className="machine-story">
        <div className="machine-intro">
          <p className="machine-kicker"><span aria-hidden="true"/> GAMING PCS / REPAIR / SWARTZ CREEK</p>
          <h1 id="home-title" className="home-hero-title">{siteContent.home.title}</h1>
          <p className="home-hero-description">{siteContent.home.description}</p>
          <div className="machine-actions">
            <Link to="/products" className="machine-primary"><ShoppingBag size={19} aria-hidden="true"/> Shop PCs <ArrowRight size={18} aria-hidden="true"/></Link>
            <Link to="/services" className="machine-secondary"><Wrench size={19} aria-hidden="true"/> Repairs & upgrades</Link>
          </div>
          <div className="machine-quick-links"><Link to="/experience">Buying your first gaming PC?</Link><Link to="/visit">Plan an in-store test</Link></div>
          <a href="#home-showroom" className="machine-scroll-link"><span>See our showroom</span><ArrowDown size={18} aria-hidden="true"/></a>
        </div>
      </div>
      <MachineArtwork />
    </div>
    <section id="home-showroom" className="machine-visit" aria-labelledby="machine-visit-title">
      <div className="machine-visit-copy">
          <p className="machine-kicker"><span aria-hidden="true"/> FROM THE SCREEN TO THE STORE</p>
          <h2 id="machine-visit-title">Real hardware.<br/>Real people.</h2>
          <p>Try a gaming PC in our Swartz Creek showroom, ask questions about the parts, and find out what fits the games you play.</p>
          <div className="machine-visit-details">
            <ResponsiveImage src="/optimized/hero-storefront-dusk.jpg" alt="The illuminated Upgrade Gaming PCs storefront on Miller Road" sizes="(min-width: 900px) 160px, 100vw" className="machine-storefront" loading="lazy" decoding="async"/>
            <div><a className="machine-address" href={siteConfig.googleMapsUrl} target="_blank" rel="noopener noreferrer"><MapPin size={16} aria-hidden="true"/>{siteConfig.address}</a><p>{siteConfig.hoursSummary}</p><p>{siteConfig.hoursNote}</p><Link className="machine-visit-link" to="/visit">Hours & directions <ArrowRight size={16} aria-hidden="true"/></Link></div>
          </div>
      </div>
      <figure className="machine-showroom-photo"><ResponsiveImage src="/optimized/storefront-interior.jpg" alt="Gaming PCs and workstations inside the Swartz Creek showroom" sizes="(min-width: 900px) 50vw, calc(100vw - 32px)" loading="lazy" decoding="async"/><figcaption>Inside the Upgrade Gaming PCs showroom.</figcaption></figure>
    </section>
    <div className="machine-handoff" aria-hidden="true"><span/><span className="machine-handoff-node"/><span/></div>
  </section>;
}
