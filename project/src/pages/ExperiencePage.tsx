import { Pause, Play, VolumeX } from 'lucide-react';
import BeforeAfterHero from '../components/experience/BeforeAfterHero';
import ExplodedPC from '../components/experience/ExplodedPC';
import LiquidSection from '../components/experience/LiquidSection';
import PhotoParticles from '../components/experience/PhotoParticles';
import MagneticType from '../components/experience/MagneticType';
import SpotlightReveal from '../components/experience/SpotlightReveal';
import GravityHeadline from '../components/experience/GravityHeadline';
import InfiniteZoom from '../components/experience/InfiniteZoom';
import SplitFlap from '../components/experience/SplitFlap';
import { useExperienceMotion } from '../components/experience/useExperienceMotion';
import '../components/experience.css';

export default function ExperiencePage() {
  const motion = useExperienceMotion();
  return <div className="exp-page" data-motion={motion.enabled ? 'active' : 'paused'}>
    <header className="exp-intro exp-wrap">
      <div className="exp-intro-top"><p className="exp-eyebrow">Upgrade Gaming PCs + Repair · Swartz Creek</p><a href="/products" className="exp-text-link">Shop current PCs</a></div>
      <h1>A little closer<br />to <em>your next PC.</em></h1>
      <div className="exp-intro-bottom"><p>Step inside the build. Meet the shop. Get a feel for what’s possible before you come play in person.</p><div className="exp-motion-control">{!motion.ready ? <span>Motion is optional</span> : motion.systemReduced ? <span><VolumeX size={17} aria-hidden="true" />Reduced motion is on</span> : <button type="button" onClick={motion.toggle} aria-pressed={motion.paused}>{motion.paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}{motion.paused ? 'Enable motion' : 'Pause motion'}</button>}<a href="#showroom-chapters">Explore at your pace</a></div></div>
    </header>
    <div className="exp-wrap"><BeforeAfterHero /></div>
    <nav id="showroom-chapters" className="exp-chapters exp-wrap" aria-label="Interactive showroom chapters"><a href="#exploded-view">Inside the build</a><a href="#particle-portrait">Behind the shop</a><a href="#spotlight-reveal">Look closer</a><a href="#gravity-headline">Time to play</a><a href="#split-flap">Your next move</a></nav>
    <div className="exp-wrap"><ExplodedPC enabled={motion.enabled} /><LiquidSection enabled={motion.enabled} />
      <section id="particle-portrait" className="exp-section exp-portrait" aria-labelledby="portrait-title">
        <div className="exp-portrait-copy"><p className="exp-eyebrow">People, not just pixels</p><h2 id="portrait-title">A real local shop.<br />A familiar face.</h2><p>We’re here in Swartz Creek to help you see what you’re buying, ask questions, and get hands-on with your next setup.</p><a className="exp-text-link" href="/about">Get to know Upgrade</a><p className="exp-caption">Move across the photo and watch the details come together.</p></div>
        <PhotoParticles mode="portrait" src="/optimized/responsive/about-hero-main-1280.webp" alt="Two people holding the Upgrade Gaming PCs sign outside the storefront" enabled={motion.enabled} />
      </section>
      <section id="dither-explosion" className="exp-section exp-dither" aria-labelledby="dither-title"><div className="exp-section-head"><div><p className="exp-eyebrow">Every pixel, a possibility</p><h2 id="dither-title">Find your spark.</h2></div><p>From everyday desktops to gaming systems, explore what’s on the showroom floor.</p></div><PhotoParticles mode="dither" src="/optimized/responsive/hero-products-rgb-975.webp" alt="An RGB-lit gaming PC photographed at Upgrade Gaming PCs" enabled={motion.enabled} /><a className="exp-text-link exp-dither-link" href="/products">See the current lineup</a></section>
      <MagneticType enabled={motion.enabled} /><SpotlightReveal enabled={motion.enabled} /><GravityHeadline enabled={motion.enabled} /><InfiniteZoom enabled={motion.enabled} /><SplitFlap enabled={motion.enabled} />
    </div>
    {!motion.systemReduced && <button type="button" className="exp-motion-dock" onClick={motion.toggle} aria-pressed={motion.paused}>{motion.paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}{motion.paused ? 'Enable motion' : 'Pause motion'}</button>}
    <div className="exp-end-note exp-wrap"><p>Play before you pay. Visit our Swartz Creek showroom to try a PC before you decide.</p><a href="/contact" className="exp-text-link">Plan your visit</a><a href="#main-content" className="exp-text-link">Back to the top</a></div>
  </div>;
}
