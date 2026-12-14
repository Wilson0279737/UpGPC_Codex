import { useState, type CSSProperties } from 'react';
import { ArrowRight, ChevronsLeftRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { siteConfig, siteContent } from '../config/site';
import { useShopMotion } from '../components/experience/useExperienceMotion';
import ResponsiveImage from '../components/ui/ResponsiveImage';
import ParticleLayer from '../components/experience/ParticleLayer';
import './shop-story.css';

const sizes = '(min-width: 1600px) 750px, (min-width: 900px) 48vw, 92vw';

function StoryPortrait() {
  const motion = useShopMotion();
  return <figure id="particle-portrait" className="story-frame story-portrait">
    <ResponsiveImage src="/optimized/about-hero-main.jpg" sizes={sizes}
      alt="Two people holding the Upgrade Gaming PCs sign outside the shop" fetchPriority="high" />
    {motion?.enabled && <ParticleLayer mode="portrait" />}
  </figure>;
}

function PhotoCompare() {
  const [value, setValue] = useState(50);
  return <section className="story-row story-renovation" id="before-after" aria-labelledby="renovation-title">
    <div>
      <p className="studio-kicker">Behind the counter</p>
      <h2 id="renovation-title">From paint rollers to gaming PCs.</h2>
      <p className="studio-lead">Before the first PC went on display, there were walls to paint.
        Drag the divider to see the work in progress and the finished showroom.</p>
      <Link to="/products" className="studio-inline-link">See what’s in stock <ArrowRight size={17} aria-hidden="true" /></Link>
    </div>
    <div className="story-frame story-compare" style={{ '--split': value + '%' } as CSSProperties}>
      <div>
        <ResponsiveImage src="/optimized/storefront-interior.jpg" alt="The completed showroom with PCs, monitors and a workbench" sizes={sizes} loading="lazy" />
        <span aria-hidden="true" className="story-tag">After</span>
      </div>
      <div className="story-before">
        <ResponsiveImage src="/optimized/about-collage-02.jpg" alt="Working on the walls of the shop during renovations" sizes={sizes} loading="lazy" />
        <span aria-hidden="true" className="story-tag">Before</span>
      </div>
      <span className="story-divider" aria-hidden="true"><ChevronsLeftRight size={22}/></span>
      <input type="range" min={0} max={100} value={value} onChange={event => setValue(event.currentTarget.valueAsNumber)}
        aria-label="Compare the renovation with the finished showroom"
        aria-valuetext={value + '% before, ' + (100 - value) + '% after'} />
    </div>
  </section>;
}

export default function AboutPage() {
  return <div className="studio-page studio-wrap shop-story">
    <section className="story-row" aria-labelledby="about-title">
      <div>
        <p className="studio-kicker">Our shop in {siteConfig.city}</p>
        <h1 id="about-title" className="studio-page-title">{siteContent.about.title}</h1>
        <p className="studio-lead">{siteContent.about.description}</p>
        <div className="story-actions">
          <Link to="/visit" className="studio-button">Plan a visit <ArrowRight size={17} aria-hidden="true" /></Link>
          <Link to="/contact" className="studio-button-secondary">Talk to us</Link>
        </div>
      </div>
      <StoryPortrait />
    </section>
    <PhotoCompare />
    <section className="story-row story-tail" aria-labelledby="about-help">
      <div>
        <p className="studio-kicker">In the store</p>
        <h2 id="about-help">Bring your questions.</h2>
      </div>
      <div>
        <p className="studio-lead">{siteContent.about.body}</p>
        <div className="story-actions">
          <Link to="/experience" className="studio-button">PC buying guide <ArrowRight size={17} aria-hidden="true" /></Link>
          <Link to="/services" className="studio-button-secondary">Repairs & upgrades</Link>
        </div>
      </div>
    </section>
  </div>;
}
