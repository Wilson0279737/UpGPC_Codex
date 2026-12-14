import { ArrowRight, Check, Clock3, Columns2, Maximize2, Monitor } from 'lucide-react';
import { type PointerEvent, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { formatPcPrice, productPath, type ListedProduct } from '../config/inventory';
import ProductSpecs from './ProductSpecs';
import SavePcButton from './SavePcButton';
import { useShopMotion } from './experience/useExperienceMotion';
import './product-cards.css';

type CardProps = {
  product: ListedProduct;
  onDetails: (product: ListedProduct) => void;
  onCompare?: () => void;
  compared?: boolean;
  compareDisabled?: boolean;
};

function PhotoStage({ product, onDetails }: Pick<CardProps, 'product' | 'onDetails'>) {
  const enabled = useShopMotion()?.enabled;
  const frame = useRef(0);
  const stage = useRef<HTMLDivElement>(null);

  function reset() {
    cancelAnimationFrame(frame.current);
    stage.current?.removeAttribute('data-spotlight');
  }
  useEffect(() => {
    if (!enabled) reset();
    return reset;
  }, [enabled]);

  // Only move the decorative light. The picture, links and target sizes stay put.
  function light(event: PointerEvent<HTMLDivElement>) {
    if (!enabled || !event.isPrimary) return;
    const {clientX, clientY, currentTarget} = event;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const bounds = currentTarget.getBoundingClientRect();
      currentTarget.style.setProperty('--light-x', (clientX - bounds.left) + 'px');
      currentTarget.style.setProperty('--light-y', (clientY - bounds.top) + 'px');
      currentTarget.setAttribute('data-spotlight', '');
    });
  }

  return <div ref={stage} className="pc-image-stage" onPointerMove={light} onPointerDown={light}
    onPointerLeave={reset} onPointerCancel={reset}>
    <Link className="pc-photo-button" aria-label={'View details for ' + product.title} to={productPath(product)}>
      {product.image
        ? <img src={product.image} alt={product.imageAlt || product.title} width="720" height="960" loading="lazy" decoding="async" />
        : <span className="pc-no-photo"><Monitor size={52} aria-hidden="true" />Ask to see this PC</span>}
    </Link>
    <button className="discovery-quick-view" type="button" onClick={() => onDetails(product)} aria-label={'Quick view: ' + product.title}>
      <Maximize2 size={16} aria-hidden="true" />Quick view
    </button>
    <SavePcButton productId={product.id} productTitle={product.title} compact />
  </div>;
}

export default function ProductCard({ product, onDetails, onCompare, compared = false, compareDisabled = false }: CardProps) {
  const reserved = product.status === 'reserved';
  const StatusIcon = reserved ? Clock3 : Check;
  return <article id={'pc-' + product.id} className="pc-card" aria-labelledby={'title-' + product.id}>
    <PhotoStage product={product} onDetails={onDetails} />
    <div className="pc-card-body">
      <div className="pc-price-row">
        <span className={'pc-stock ' + (reserved ? 'pc-stock--reserved' : '')}>
          <StatusIcon size={13} aria-hidden="true" />{reserved ? 'Reserved' : 'Available'}
        </span>
        <span className="pc-shop-label">{product.formFactor === 'laptop' ? 'Laptop' : 'Desktop'}</span>
      </div>
      <h2 id={'title-' + product.id}><Link to={productPath(product)}>{product.title}</Link></h2>
      <span className="pc-price">{formatPcPrice(product.price)}</span>
      <ProductSpecs product={product} />
      <div className="pc-card-actions">
        <Link className="pc-action pc-action--primary" to={productPath(product)}>
          Explore this PC <ArrowRight size={17} aria-hidden="true" />
        </Link>
        {onCompare && <button className="compare-toggle" type="button" aria-pressed={compared}
          disabled={compareDisabled} aria-label={(compared ? 'Added to comparison, remove: ' : 'Compare this PC: ') + product.title} onClick={onCompare}>
          {compared ? <Check size={17} aria-hidden="true" /> : <Columns2 size={17} aria-hidden="true" />}
          {compared ? 'Added to comparison' : 'Compare this PC'}
        </button>}
      </div>
    </div>
  </article>;
}
