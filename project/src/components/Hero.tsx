import { useEffect, useRef } from 'react';
import { ArrowDown, ArrowRight, MapPin, ShoppingBag, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';
import { siteConfig, siteContent } from '../config/site';
import ResponsiveImage from './ui/ResponsiveImage';
import { useShopMotion } from './ShopEffects';
import { machineProgress, sampleMachine } from './homeMachineMotion';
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

function MachineArtwork({stageRef}: {stageRef: React.RefObject<HTMLDivElement>}) {
  return <div ref={stageRef} className="home-machine-stage" aria-label="Upgrade Gaming PCs illuminated brand and showroom">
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
    <div className="machine-portal" aria-hidden="true">
      <ResponsiveImage src="/optimized/storefront-interior.jpg" alt="" sizes="(min-width: 1200px) 660px, (min-width: 900px) 50vw, 100vw" className="machine-portal-photo" loading="lazy" decoding="async"/>
      <div className="machine-portal-shade"/>
      <div className="machine-portal-caption"><span>THE REAL SHOWROOM</span><strong>Come play.</strong></div>
    </div>
    <div className="machine-frame" aria-hidden="true"><span/><span/><span/><span/></div>
    <div className="machine-status" aria-hidden="true">
      <div className="machine-status-text"><span className="machine-status-dot"/><span className="machine-status-label"/></div>
      <div className="machine-status-track"><span/></div>
      <span className="machine-status-end">05</span>
    </div>
  </div>;
}

export default function Hero(){
  const rootRef=useRef<HTMLDivElement>(null);
  const stageRef=useRef<HTMLDivElement>(null);
  const motion=useShopMotion();
  const enabled=Boolean(motion?.enabled);
  useEffect(()=>{
    const root=rootRef.current;
    const stage=stageRef.current;
    if(!root||!stage||!enabled) return;
    const media=window.matchMedia('(min-width: 900px) and (min-height: 660px)');
    let frame=0;
    let active=true;
    let anchor=0, travel=1;
    let last=-1;
    root.dataset.machineActive='true';
    const measure=()=>{
      anchor=media.matches?Number.parseFloat(getComputedStyle(stage).top)||112:Number.parseFloat(getComputedStyle(root.parentElement!).paddingTop)||92;
      travel=media.matches?Math.max(1,root.offsetHeight-stage.offsetHeight):Math.max(72, Math.min(170, stage.offsetHeight*.44));
      root.dataset.machineTravel=String(travel);
      root.dataset.machineAnchor=String(anchor);
      last=-1;
    };
    const draw=()=>{
      frame=0;
      const top=root.getBoundingClientRect().top;
      const p=machineProgress(top,anchor,travel);
      if(Math.abs(p-last)<.0003) return;
      last=p;
      const s=sampleMachine(p);
      root.dataset.machineProgress=p.toFixed(4);
      root.dataset.machineScene=s.scene;
      const values:Record<string,number|string>={
        progress:p, 'logo-opacity':s.logoOpacity, 'logo-scale':s.logoScale, 'logo-brightness':s.logoBrightness,
        'hardware-opacity':s.hardwareOpacity, 'hardware-scale':s.hardwareScale, 'halo-opacity':s.haloOpacity,
        'trace-offset':s.traceOffset, 'trace-opacity':s.traceOpacity, 'sweep-x':s.sweepX+'%', 'sweep-opacity':s.sweepOpacity,
        'portal-x':s.portalX+'%', 'portal-y':s.portalY+'%', 'shop-opacity':s.shopOpacity, 'shop-scale':s.shopScale, 'caption-opacity':s.captionOpacity,
      };
      for(const [key,value] of Object.entries(values)) root.style.setProperty('--machine-'+key,typeof value==='number'?value.toFixed(4):value);
    };
    const queue=()=>{if(active&&!frame) frame=requestAnimationFrame(draw);};
    const resize=()=>{measure();queue();};
    const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
      active=entries[0].isIntersecting;
      if(active){measure();queue();}
      else if(frame){cancelAnimationFrame(frame);frame=0;}
    },{rootMargin:'120px'});
    const sizeObserver=typeof ResizeObserver==='undefined'?null:new ResizeObserver(resize);
    observer?.observe(root);
    sizeObserver?.observe(root);
    sizeObserver?.observe(stage);
    window.addEventListener('scroll',queue,{passive:true});
    window.addEventListener('resize',resize,{passive:true});
    media.addEventListener('change',resize);
    measure();draw();
    return ()=>{
      observer?.disconnect();sizeObserver?.disconnect();
      window.removeEventListener('scroll',queue);window.removeEventListener('resize',resize);media.removeEventListener('change',resize);
      if(frame)cancelAnimationFrame(frame);
      root.removeAttribute('style');root.dataset.machineActive='false';root.dataset.machineScene='standby';root.dataset.machineProgress='0';
      delete root.dataset.machineTravel;delete root.dataset.machineAnchor;
    };
  },[enabled]);
  return <section id="home" className="home-machine" aria-labelledby="home-title">
    <div ref={rootRef} className="home-machine-grid" data-machine-active="false" data-machine-progress="0" data-machine-scene="standby">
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
          <a href="#home-showroom" className="machine-scroll-link"><span>Scroll into the showroom</span><ArrowDown size={18} aria-hidden="true"/></a>
        </div>
        <section id="home-showroom" className="machine-visit" aria-labelledby="machine-visit-title">
          <p className="machine-kicker"><span aria-hidden="true"/> FROM THE SCREEN TO THE STORE</p>
          <h2 id="machine-visit-title">Real hardware.<br/>Real people.</h2>
          <p>Try a gaming PC in our Swartz Creek showroom, ask questions about the parts, and find out what fits the games you play.</p>
          <figure className="machine-mobile-showroom"><ResponsiveImage src="/optimized/storefront-interior.jpg" alt="Gaming PCs and workstations inside the Swartz Creek showroom" sizes="(min-width: 768px) 660px, calc(100vw - 32px)" loading="lazy" decoding="async"/><figcaption>Inside the Upgrade Gaming PCs showroom.</figcaption></figure>
          <div className="machine-visit-details">
            <ResponsiveImage src="/optimized/hero-storefront-dusk.jpg" alt="The illuminated Upgrade Gaming PCs storefront on Miller Road" sizes="(min-width: 900px) 160px, 100vw" className="machine-storefront" loading="lazy" decoding="async"/>
            <div><a className="machine-address" href={siteConfig.googleMapsUrl} target="_blank" rel="noopener noreferrer"><MapPin size={16} aria-hidden="true"/>{siteConfig.address}</a><p>{siteConfig.hoursSummary}</p><p>{siteConfig.hoursNote}</p><Link className="machine-visit-link" to="/visit">Hours & directions <ArrowRight size={16} aria-hidden="true"/></Link></div>
          </div>
        </section>
      </div>
      <MachineArtwork stageRef={stageRef}/>
    </div>
    <div className="machine-handoff" aria-hidden="true"><span/><span className="machine-handoff-node"/><span/></div>
  </section>;
}
