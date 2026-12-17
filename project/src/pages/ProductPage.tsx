import Price from '../components/Price';
import { useRecordView } from '../components/recent';
import ProductPhoto from '../components/ProductPhoto';
import { Link, useParams } from 'react-router-dom';
import { ArrowUpRight, Mail, Monitor, Phone } from 'lucide-react';
import { conditionLabel, formatPcPrice, inventory as cmsInventory, productPath, soldInventory } from '../config/inventory';
import { useStoreInventory } from '../config/storeInventory';
import { siteConfig, siteContent } from '../config/site';
import ProductSpecs from '../components/ProductSpecs';
import SavePcButton from '../components/SavePcButton';
import NotFoundPage from './NotFoundPage';
import '../components/product-cards.css';
import '../components/discovery.css';

const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

export default function ProductPage() {
  const { inventory } = useStoreInventory();
  const { productId } = useParams();
  const product = [...inventory, ...soldInventory].find(pc => pc.id === productId);
  useRecordView(product);
  if (!product && cmsInventory.some(pc => pc.id === productId)) {
    return <section className="studio-page studio-wrap">
      <h1 className="studio-page-title">This PC isn’t currently listed.</h1>
      <div className="agency-actions">
        <Link className="studio-button" to="/products">Shop available PCs</Link>
        <Link className="studio-button-secondary" to="/contact">Ask about similar PCs</Link>
      </div>
    </section>;
  }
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
          {sold ? 'Sold' : reserved ? 'Reserved' : 'Available · call to confirm'}
        </span>
        <h1>{product.title}</h1>
        {sold && <p className="pc-historical-label">Last advertised listing price</p>}
        {sold && <p className="product-page-price">{typeof product.price !== 'number' ? 'Price not recorded' : formatPcPrice(product.price)}</p>}
      </header>
      <div className="product-page-photo">
        {product.image ? <ProductPhoto key={product.id} src={product.image} alt={product.imageAlt || product.title} /> : <Monitor size={90} aria-label="Ask to see this PC in the showroom" />}
        {sold && product.image && <p>Previously sold system · archive photograph</p>}
      </div>
      <div className="product-page-copy">
        <ProductSpecs product={product} />
        <div className="discovery-actions pc-purchase">

          {product.marketplaceUrl && !sold && !reserved && <a className="discovery-button secondary" href={product.marketplaceUrl} target="_blank" rel="noopener noreferrer">
            View on Marketplace <ArrowUpRight size={17} aria-hidden="true" />
          </a>}
          <a className="discovery-text-link" href={questionUrl}><Mail size={17} aria-hidden="true" />Email the shop</a>
        </div>
        <details className="product-notes"><summary>Listing details</summary>
        <dl className="product-page-facts"><div><dt>Condition</dt><dd>{conditionLabel(product.condition)}</dd></div><div><dt>System type</dt><dd>{product.formFactor === 'laptop' ? 'Laptop' : 'Desktop'}</dd></div>{product.brand && <div><dt>Brand</dt><dd>{product.brand}</dd></div>}</dl>
        <p className="discovery-body">{product.description}</p>
        {product.marketplaceVerifiedOn && <p className="discovery-note">Listing checked <time dateTime={product.marketplaceVerifiedOn}>{dateFormat.format(new Date(product.marketplaceVerifiedOn + 'T00:00:00Z'))}</time>. {sold ? 'This is an archived listing.' : 'Confirm availability before visiting.'}</p>}
        {product.marketplaceUrl && (sold || reserved) && <a className="discovery-text-link" href={product.marketplaceUrl} target="_blank" rel="noopener noreferrer">{sold ? 'Original Facebook Marketplace listing' : 'View this PC on Facebook Marketplace'}</a>}
        </details>
        {!sold && <div className="pc-page-save"><SavePcButton productId={product.id} productTitle={product.title} /><p className="discovery-note">Saving a PC does not reserve it.</p></div>}
      </div>
    </div>
    <details className="product-notes">
      <summary>Warranty & pickup</summary>
      <p>{product.warrantyNote || siteContent.policies.warranty}</p>
      <p>{siteContent.policies.pickup}</p><p>{siteContent.policies.shipping}</p>
      <div className="discovery-actions"><Link className="discovery-text-link" to="/visit">Plan your visit</Link><Link className="discovery-text-link" to="/policies">Shop policies</Link></div>
    </details>
    <div className="product-call-bar">
      {sold ? <Link to="/products">Shop available PCs</Link> : <Price price={product.price} />}
      <a className="studio-button" href={siteConfig.phoneHref}><Phone size={18} aria-hidden="true" />{sold || reserved ? 'Ask about similar PCs' : 'Call about this PC'}</a>
    </div>
  </article>;
}
