import { createContext, lazy, Suspense, useContext, useState, useEffect, useId, useRef, type PointerEvent, type ReactNode, type CSSProperties } from 'react';
import { ArrowRight, Maximize2, Minimize2 } from 'lucide-react';
import { useExperienceMotion } from './experience/useExperienceMotion';

const MotionContext = createContext<ReturnType<typeof useExperienceMotion> | null>(null);
export function ShopMotionProvider({children}:{children:ReactNode}) {
  const motion=useExperienceMotion();
  return <MotionContext.Provider value={motion}><div data-agency-motion={motion.enabled?'on':'off'}>{children}</div></MotionContext.Provider>;
}
export function useShopMotion(){ return useContext(MotionContext); }
export function MotionPreference(){
  const motion=useContext(MotionContext);
  if(!motion || !motion.ready) return <span className="agency-motion-setting">Motion: optional</span>;
  if(motion.systemReduced) return <span className="agency-motion-setting">Motion reduced by device</span>;
  return <button className="agency-motion-setting" type="button" onClick={motion.toggle} aria-pressed={motion.paused}>{motion.paused?'Enable decorative motion':'Pause decorative motion'}</button>;
}
const scenes=[
  {title:'Inside the showroom',src:'/optimized/responsive/storefront-interior-1280.webp',alt:'Inside the Upgrade Gaming PCs showroom'},
  {title:'A closer look at a build',src:'/optimized/responsive/home-hero-1280.webp',alt:'RGB-lit gaming PC components photographed at the shop'},
  {title:'At the storefront',src:'/optimized/responsive/hero-storefront-dusk-1275.webp',alt:'Upgrade Gaming PCs storefront in Swartz Creek'}
];
export function PhotoCompare(){
  const [value,setValue]=useState(50);
  return <section className="agency-section" id="before-after" aria-labelledby="shop-comparison-title">
    <h2 id="shop-comparison-title">From the screen to the showroom.</h2>
    <p>See a real gaming PC, then the local shop where you can try a system for yourself.</p>
    <div className="agency-compare-photo" style={{'--compare-position':value+'%'} as CSSProperties}>
      <img src={scenes[0].src} alt={scenes[0].alt} width="1280" height="960" loading="lazy" decoding="async"/>
      <img className="agency-compare-overlay" src={scenes[1].src} alt={scenes[1].alt} width="1280" height="960" loading="lazy" decoding="async"/>
      <span className="agency-compare-divider" aria-hidden="true"/><span className="agency-scene-label left">The build</span><span className="agency-scene-label right">The shop</span>
    </div>
    <label className="agency-range">Reveal more of either photo<input type="range" min={0} max={100} value={value} onChange={e=>setValue(Number(e.target.value))} aria-valuetext={value+'% PC photo, '+(100-value)+'% showroom photo'}/></label>
  </section>;
}
const parts=[
  {name:'Graphics card (GPU)',text:'Draws game graphics; resolution and visual settings affect performance.',x:0,y:38,fill:'#9874d5'},
  {name:'Processor (CPU)',text:'Runs game logic, background tasks and everyday applications.',x:-28,y:-34,fill:'#b6c7e2'},
  {name:'Memory (RAM)',text:'Holds active data; capacity matters for games and multitasking.',x:36,y:-12,fill:'#7bd4cb'},
  {name:'Storage (SSD or hard drive)',text:'Stores games and files. Storage speed affects loading, not a guaranteed frame rate.',x:32,y:48,fill:'#e3b97e'}
];
export function PartsExplainer(){
  const [expanded,setExpanded]=useState(false);
  return <section id="exploded-view" className="agency-section" aria-labelledby="parts-heading">
    <div className="agency-heading"><div><p className="agency-kicker">Know what you're buying</p><h2 id="parts-heading">Inside a gaming PC</h2></div><button className="studio-button-secondary" type="button" aria-pressed={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'Reassemble diagram':'Separate the parts'}</button></div>
    <div className="agency-parts"><div className={'agency-parts-visual '+(expanded?'is-expanded':'')}><svg viewBox="0 0 300 230" role="img" aria-label="Illustrative PC tower with graphics card, processor, RAM and storage"><rect x="82" y="22" width="136" height="178" rx="8" fill="#191923" stroke="#ac8bd9" strokeWidth="2"/><rect x="96" y="35" width="108" height="147" rx="3" fill="#292435" stroke="#716383"/><path d="M106 48h88M106 165h88M111 48v117M189 48v117" stroke="#625775" fill="none"/>
    {parts.map((part,index)=><g key={part.name} className="agency-part" style={{transform:expanded?'translate('+part.x+'px,'+part.y+'px)':'translate(0,0)'}}><rect x={index===0?105:index===1?116:index===2?170:151} y={index===0?104:index===1?65:index===2?57:150} width={index===0?86:index===1?38:index===2?15:38} height={index===0?30:index===1?35:index===2?42:21} rx="3" fill={part.fill} stroke="#17131f" strokeWidth="2"/>{index===0&&<><circle cx="129" cy="119" r="9" fill="#292435"/><circle cx="166" cy="119" r="9" fill="#292435"/></>}</g>)}</svg></div>
    <dl>{parts.map(part=><div key={part.name}><dt><span style={{background:part.fill}} aria-hidden="true"/>{part.name}</dt><dd>{part.text}</dd></div>)}</dl></div>
    <p className="agency-small">Illustration only, not the exact layout of any listed PC. Ask the shop about compatibility, upgrade options and real game testing.</p>
  </section>;
}
const PhotoParticles=lazy(()=>import('./experience/PhotoParticles'));
export function StoryPortrait(){
  const motion=useContext(MotionContext);
  const [active,setActive]=useState(false);
  const src='/optimized/responsive/about-hero-main-1280.webp';
  const alt='Two people holding the Upgrade Gaming PCs sign outside the storefront';
  const still=<img className="agency-portrait-photo" src={src} alt={alt} width="1280" height="960" loading="lazy" decoding="async"/>;
  return <section id="particle-portrait" className="agency-section" aria-labelledby="portrait-heading"><div className="agency-heading"><div><h2 id="portrait-heading">People, not just pixels.</h2><p>Get to know the faces behind the shop.</p></div>{motion?.enabled&&<button type="button" className="agency-link" aria-pressed={active} onClick={()=>setActive(!active)}>{active?'Return to photo':'Explore this photo in motion'}</button>}</div><div className="agency-portrait">{active&&motion?.enabled?<Suspense fallback={still}><PhotoParticles mode="portrait" src={src} alt={alt} enabled/></Suspense>:still}</div></section>;
}
export function ShowroomViews(){
  const [index,setIndex]=useState(0);
  const scene=scenes[index];
  return <section className="agency-section" id="infinite-zoom" aria-labelledby="visit-views-title"><div className="agency-heading"><div><h2 id="visit-views-title">Take a look before you visit.</h2><p>Three views of the shop and a photographed build. Current inventory may differ.</p></div></div><div className="agency-view"><img key={scene.src} src={scene.src} alt={scene.alt} width="1280" height="960" loading="lazy" decoding="async"/><span className="agency-scene-label left">{scene.title}</span></div><div className="agency-view-controls" role="group" aria-label="Choose a showroom photo">{scenes.map((view,i)=><button type="button" key={view.title} aria-pressed={i===index} onClick={()=>setIndex(i)}>{view.title}</button>)}</div></section>;
}
export function ProductPhoto({src,alt}:{src:string;alt:string}){
  const [inspect,setInspect]=useState(false);
  const motion=useContext(MotionContext);
  const [pixels,setPixels]=useState(false);
  const canPixels=Boolean(motion?.enabled&&src.startsWith('/')&&!src.startsWith('//'));
  const pixelMode=canPixels&&pixels;
  return <><div className={'agency-inspect '+(inspect?'is-inspecting':'')}>{pixelMode?<Suspense fallback={<img src={src} alt={alt} width="720" height="960"/>}><PhotoParticles mode="dither" src={src} alt={alt} enabled/></Suspense>:<a href={src} target="_blank" rel="noopener noreferrer" aria-label={'Open full-size photograph of '+alt}><img src={src} alt={alt} width="720" height="960" fetchPriority="high"/></a>}</div><button className="agency-inspect-button studio-button-secondary" type="button" aria-pressed={inspect} onClick={()=>{setPixels(false);setInspect(!inspect)}}>{inspect?<Minimize2 size={18} aria-hidden="true"/>:<Maximize2 size={18} aria-hidden="true"/>}{inspect?'Show whole photo':'Inspect photo detail'}</button>{canPixels&&<button className="agency-link agency-pixel-toggle" type="button" aria-pressed={pixelMode} onClick={()=>{setInspect(false);setPixels(!pixels)}}>{pixelMode?'Return to original photo':'Discover pixel effect'}</button>}</>;
}
export function StockCount({count}:{count:number}){
  return <span className="agency-flap" aria-hidden="true"><span key={count}>{count}</span></span>;
}
export function MagneticArrow(){return <ArrowRight className="agency-magnetic-arrow" size={19} aria-hidden="true"/>;}

/** The brand line stays readable. Only decorative letter offsets respond to a nearby pointer. */
export function MagneticText({text}:{text:string}){
  const motion=useContext(MotionContext);
  const ref=useRef<HTMLSpanElement>(null);
  const frame=useRef(0);
  const [pulse,setPulse]=useState(false);
  const enabled=Boolean(motion?.enabled);
  const reset=()=>{
    cancelAnimationFrame(frame.current);frame.current=0;
    ref.current?.querySelectorAll<HTMLElement>('.agency-letter').forEach(el=>{el.style.removeProperty('--mag-x');el.style.removeProperty('--mag-y');});
  };
  useEffect(()=>{if(!enabled){reset();setPulse(false);}return reset;},[enabled]);
  const move=(e:PointerEvent<HTMLSpanElement>)=>{
    if(!enabled||e.pointerType!=='mouse') return;
    const {clientX,clientY}=e;
    cancelAnimationFrame(frame.current);
    frame.current=requestAnimationFrame(()=>{
      const letters=Array.from(ref.current?.querySelectorAll<HTMLElement>('.agency-letter')||[]);
      const positions=letters.map(el=>{
        const r=el.getBoundingClientRect();
        const x=r.left+r.width/2-clientX,y=r.top+r.height/2-clientY;
        const dist=Math.hypot(x,y),force=Math.max(0,1-dist/68)*5;
        return {x:x/Math.max(1,dist)*force,y:y/Math.max(1,dist)*force};
      });
      letters.forEach((el,i)=>{el.style.setProperty('--mag-x',positions[i].x+'px');el.style.setProperty('--mag-y',positions[i].y+'px');});
      frame.current=0;
    });
  };
  return <span ref={ref} className={'agency-magnetic-text'+(pulse&&enabled?' agency-gravity-pulse':'')} onPointerMove={move} onPointerLeave={reset} onPointerCancel={reset} onPointerDown={()=>{if(enabled)setPulse(true)}} onAnimationEnd={()=>setPulse(false)}>{text.split(' ').map((word,i)=><span key={i}>{i>0?' ':''}<span className="agency-word">{Array.from(word).map((letter,j)=><span className="agency-letter" key={j}>{letter}</span>)}</span></span>)}</span>;
}
export function LiquidAccent(){
 const motion=useContext(MotionContext);
 const id='repair-ripple-'+useId().replace(/:/g,'');
 return <svg className="agency-liquid-accent" aria-hidden="true" viewBox="0 0 180 12" preserveAspectRatio="none"><defs><filter id={id} x="-10%" y="-100%" width="120%" height="300%"><feTurbulence type="fractalNoise" baseFrequency=".036 .12" numOctaves="1" seed="7" result="ripple"/><feDisplacementMap in="SourceGraphic" in2="ripple" scale="6" xChannelSelector="R" yChannelSelector="G"/></filter></defs><path className="agency-liquid-wave" d="M0 6H180" stroke="currentColor" strokeWidth="2.5" fill="none" filter={motion?.enabled?'url(#'+id+')':undefined}/></svg>;
}
