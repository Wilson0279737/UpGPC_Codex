import { PartsExplainer } from '../components/ShopEffects';
import ProductPhoto from '../components/ProductPhoto';
import { Link, useParams } from 'react-router-dom';
import { ArrowUpRight, Mail, Monitor, Phone } from 'lucide-react';
import { conditionLabel, formatPcPrice, inventory, productPath, soldInventory } from '../config/inventory';
import { siteConfig, siteContent } from '../config/site';
import ProductSpecs from '../components/ProductSpecs';
import SavePcButton from '../components/SavePcButton';
import NotFoundPage from './NotFoundPage';
import '../components/product-cards.css';
import '../components/discovery.css';

const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

export default function ProductPage() {
  const { productId } = useParams();
  const product = [...inventory, ...soldInventory].find(pc => pc.id === productId);
  if (!product) return <NotFoundPage />;
  const sold = product.status === 'sold';
  const reserved = product.status === 'reserved';
  const question = new URLSearchParams({
    subject: (sold || reserved ? 'Looking for a PC similar to ' : 'Question about ') + product.title,
    body: 'PC listing: ' + siteConfig.siteUrl + productPath(product) + '\n\n',
  });
  const questionUrl = siteConfig.emailHref + '?' + question.toString().replace(/\+/g, '%20');
  return <article className="studio-page product-page studio-wrap">
    <nav className="discovery-breadcrumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><span aria-hidden="true">/</span><Link to="/products">Shop PCs</Link><span aria-hidden="true">/</span><span aria-current="page">{product.title}</span></nav>
    <div className="product-page-grid">
      <header className="product-page-copy product-page-heading">
        <span className={`product-page-status ${sold || reserved ? 'is-unavailable' : ''}`}>
          {sold ? 'Sold · no longer available' : reserved ? 'Reserved · not currently available to buy' : 'Listed as available · call to confirm'}
        </span>
        <h1>{product.title}</h1>
        {sold && <p className="pc-historical-label">Last advertised listing price</p>}
        <p className="product-page-price">{sold && typeof product.price !== 'number' ? 'Price not recorded' : formatPcPrice(product.price)}</p>
      </header>
      <div className="product-page-photo">
        {product.image ? <ProductPhoto key={product.id} src={product.image} alt={product.imageAlt || product.title} /> : <Monitor size={90} aria-label="Ask to see this PC in the showroom" />}
        {sold && product.image && <p>Previously sold system · archive photograph</p>}
      </div>
      <div className="product-page-copy">
        <div className="discovery-actions pc-purchase">
          <a className="discovery-button" href={siteConfig.phoneHref}><Phone size={18} aria-hidden="true" />{sold || reserved ? 'Ask about similar PCs' : 'Call about this PC'}</a>
          {product.marketplaceUrl && !sold && !reserved && <a className="discovery-button secondary" href={product.marketplaceUrl} target="_blank" rel="noopener noreferrer">
            View on Marketplace <ArrowUpRight size={17} aria-hidden="true" />
          </a>}
          <a className="discovery-text-link" href={questionUrl}><Mail size={17} aria-hidden="true" />Email the shop</a>
        </div>
        <ProductSpecs product={product} />
        <dl className="product-page-facts"><div><dt>Condition</dt><dd>{conditionLabel(product.condition)}</dd></div><div><dt>System type</dt><dd>{product.formFactor === 'laptop' ? 'Laptop' : 'Desktop'}</dd></div>{product.brand && <div><dt>Brand</dt><dd>{product.brand}</dd></div>}</dl>
        <p className="discovery-body">{product.description}</p>
        {product.marketplaceVerifiedOn && <p className="discovery-note">Listing checked <time dateTime={product.marketplaceVerifiedOn}>{dateFormat.format(new Date(product.marketplaceVerifiedOn + 'T00:00:00Z'))}</time>. {sold ? 'This is an archived listing.' : 'Please confirm price and availability with the shop before visiting.'}</p>}
        {product.marketplaceUrl && (sold || reserved) && <a className="discovery-text-link" href={product.marketplaceUrl} target="_blank" rel="noopener noreferrer">{sold ? 'Original Facebook Marketplace listing' : 'View this PC on Facebook Marketplace'}</a>}
        {!sold && <div className="pc-page-save"><SavePcButton productId={product.id} productTitle={product.title} /><p className="discovery-note">Saving a PC does not reserve it.</p></div>}
      </div>
    </div>
    <section className="discovery-panel" aria-labelledby="buying-this-pc"><h2 id="buying-this-pc">{sold ? 'Looking for your own setup?' : 'See it before you decide.'}</h2><p>{sold ? 'Browse the current inventory or talk through a custom system with the shop.' : `Play before you pay at ${siteConfig.address}. Call to arrange a visit and confirm this system is on the floor.`}</p><div className="discovery-policy-grid"><div><h3>Warranty</h3><p>{product.warrantyNote || siteContent.policies.warranty}</p></div><div><h3>Pickup & shipping</h3><p>{siteContent.policies.pickup}</p><p>{siteContent.policies.shipping}</p></div></div><div className="discovery-actions"><Link className="discovery-text-link" to="/visit">Plan your visit</Link><Link className="discovery-text-link" to="/policies">Warranty & service information</Link><Link className="discovery-text-link" to="/products">Browse current PCs</Link></div></section>
    {!sold && <PartsExplainer />}
  </article>;
}
