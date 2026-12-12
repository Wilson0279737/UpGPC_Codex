import { Link } from 'react-router-dom';
import BuyerGuide from '../components/BuyerGuide';
import { PartsExplainer } from '../components/ShopEffects';
import { siteConfig } from '../config/site';
import './buying-guide.css';

const questions=[
 {question:'What should I know before buying a gaming PC for my child?',answer:'Bring a list of the games they play, their monitor resolution, and your full budget. Ask what is included, how to get connected, and what settings to expect. You do not need to know every component name.'},
 {question:'Can I tell how fast a PC will be from its graphics card alone?',answer:'No. Performance depends on the complete system, the game, resolution, settings, drivers and background tasks. Compare listed specifications and ask about an in-store demonstration rather than relying on a universal frame-rate claim.'},
 {question:'What else might I need?',answer:'Depending on your setup, you may need a monitor, keyboard, mouse, audio, internet connection or operating-system license. Confirm what comes with the specific computer before purchasing.'},
 {question:'Should I repair or upgrade my existing computer instead?',answer:'It depends on its condition, components, compatibility and your goals. The shop can discuss the available options before you decide whether to replace it.'},
 {question:'How do I check warranty coverage?',answer:'Review the information for the particular PC and confirm its terms with the shop before purchasing. Coverage can vary.'}
];
export default function ExperiencePage(){
 return <article className="studio-wrap studio-page buying-guide-page"><header className="buying-guide-intro"><p className="agency-kicker">A practical guide from your local PC shop</p><h1 className="studio-page-title">Find a gaming PC that fits your life.</h1><p>Whether you are buying your first computer, shopping for someone else or upgrading, start with the games you want to play and what you want to spend.</p><div className="agency-actions"><Link className="studio-button" to="/products">Browse current PCs</Link><Link className="studio-button-secondary" to="/visit">Play before you pay</Link></div></header><BuyerGuide/><PartsExplainer/><section className="agency-section buying-guide-faq" aria-labelledby="buying-questions"><h2 id="buying-questions">Common buying questions</h2>{questions.map(item=><details key={item.question}><summary>{item.question}</summary><p>{item.answer}</p></details>)}<div className="agency-actions"><Link className="agency-link" to="/policies">Warranty and service information</Link><Link className="agency-link" to="/services">Repairs and upgrades</Link></div></section><section className="agency-section"><h2>Get a real answer before you spend.</h2><p>Tell us what you need at the Swartz Creek shop, or call to talk through your options.</p><div className="agency-actions"><a className="studio-button" href={siteConfig.phoneHref}>Call the shop</a><Link className="studio-button-secondary" to="/visit">Plan your visit</Link></div></section></article>;
}
