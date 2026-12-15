import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { siteConfig } from '../config/site';
export function BudgetLinks() {
  return (
    <div className="agency-budget" aria-label="Shop by maximum price">
      {['500', '1000', '1500', '2500'].map((value) => (
        <Link key={value} to={'/products?budget=' + value + '#inventory'}>
          Up to{' '}
          {Number(value).toLocaleString('en-US', {
            style: 'currency',
            currency: 'USD',
            maximumFractionDigits: 0,
          })}
        </Link>
      ))}
      <Link to="/products#inventory">All budgets</Link>
    </div>
  );
}
export default function BuyerGuide({ compact = false }: { compact?: boolean }) {
  return (
    <section className="agency-section" aria-labelledby="buyer-guide-title">
      <div className="agency-heading">
        <div>
          <p className="agency-kicker">Choosing a PC</p>
          <h2 id="buyer-guide-title">Buying your first gaming PC?</h2>
        </div>
        <Link className="agency-link" to="/visit">
          Try a PC in person <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <div className="agency-steps">
        <div>
          <span aria-hidden="true">01</span>
          <h3>Tell us what you play</h3>
          <p>Game names, monitor resolution and whether you want to stream help us understand your needs.</p>
        </div>
        <div>
          <span aria-hidden="true">02</span>
          <h3>Set your total budget</h3>
          <p>Include any monitor, keyboard and mouse you need. Ask what is included with a specific PC.</p>
        </div>
        <div>
          <span aria-hidden="true">03</span>
          <h3>Compare and try it</h3>
          <p>
            Compare actual listed specs and call to discuss a demonstration. Performance varies by game and
            settings.
          </p>
        </div>
      </div>
      {compact ? (
        <Link className="agency-link" to="/experience">
          Read the PC buying guide <ArrowRight size={16} aria-hidden="true" />
        </Link>
      ) : (
        <>
          <h3>Shop by maximum price</h3>
          <BudgetLinks />
          <p className="agency-small">
            No match? Ask about a custom build or future inventory. A budget is not a guarantee of a
            particular configuration.
          </p>
          <div className="agency-actions">
            <a className="studio-button" href={siteConfig.phoneHref}>
              Talk through your budget
            </a>
            <Link className="studio-button-secondary" to="/services/custom-builds">
              Custom builds
            </Link>
          </div>
        </>
      )}
    </section>
  );
}
