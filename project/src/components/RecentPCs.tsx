import { useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { productPath, type ListedProduct } from '../config/inventory';
import { useStoreInventory } from '../config/storeInventory';
import Price from './Price';
import { clearRecent, readRecent, recentEvent } from './recent';
import './product-cards.css';

export default function RecentPCs() {
  const { inventory } = useStoreInventory();
  const [recent, setRecent] = useState<ListedProduct[]>([]);
  useEffect(() => {
    const sync = () => setRecent(readRecent(inventory));
    sync();
    window.addEventListener(recentEvent, sync);
    return () => window.removeEventListener(recentEvent, sync);
  }, [inventory]);
  if (!recent.length) return null;
  return <section className="recent-pcs studio-container" aria-label="Recently viewed PCs">
    <div className="recent-header">
      <h2>Recently viewed</h2>
      <button type="button" onClick={clearRecent}>Clear history</button>
    </div>
    <div className="recent-links">
      {recent.map(pc => <Link key={pc.id} to={productPath(pc)}>
        {pc.image && <img src={pc.image} alt="" width="74" height="92" loading="lazy" />}
        <span>
          <b>{pc.title}</b>
          {pc.status === 'reserved' && <small>Reserved</small>}
          <Price price={pc.price} />
        </span>
        <ArrowUpRight aria-hidden="true" size={18} />
      </Link>)}
    </div>
  </section>;
}
