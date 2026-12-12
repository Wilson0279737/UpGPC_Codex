import { Link } from 'react-router-dom';
import { siteContent, siteConfig } from '../config/site';
import '../components/discovery.css';

export default function PoliciesPage() {
  const sections = [
    ['warranty', 'PC warranty', siteContent.policies.warranty],
    ['repairs', 'Repairs & diagnostic charges', siteContent.policies.repairs],
    ['trade-ins', 'Trade-ins', siteContent.policies.tradeIns],
    ['pickup', 'Visiting & pickup', siteContent.policies.pickup],
    ['shipping', 'Shipping & delivery', siteContent.policies.shipping],
  ];
  return <div className="studio-page studio-wrap discovery-page"><header className="discovery-intro"><p className="studio-kicker">Before you buy or bring in a PC</p><h1 className="studio-page-title">Warranty & service information</h1><p className="studio-lead">Ask us about the terms that apply to your specific system or repair before making a decision.</p></header><div className="discovery-policy-grid">{sections.map(([id,title,body]) => <section key={id} id={id} className="discovery-panel"><h2>{title}</h2><p>{body}</p></section>)}</div><section className="discovery-panel"><h2>Questions about a specific PC?</h2><p>Give us the listing name or tell us which computer you are bringing in. We can discuss the next step with you.</p><div className="discovery-actions"><a className="discovery-button" href={siteConfig.phoneHref}>Call {siteConfig.phone}</a><Link className="discovery-button secondary" to="/contact">Contact the shop</Link><Link className="discovery-text-link" to="/products">Browse PCs</Link></div></section></div>;
}
