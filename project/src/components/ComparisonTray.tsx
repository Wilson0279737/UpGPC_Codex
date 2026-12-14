import { Link } from 'react-router-dom';
import { ArrowUp, ArrowRight } from 'lucide-react';
import { formatPcPrice, productPath, conditionLabel, type ListedProduct } from '../config/inventory';
import { siteConfig } from '../config/site';
import { MAX_COMPARE } from '../lib/compare.mjs';

const fields: { name: string; value: (pc: ListedProduct) => string }[] = [
  { name: 'Price', value: pc => formatPcPrice(pc.price) },
  { name: 'Stock', value: pc => pc.status === 'reserved' ? 'Reserved' : 'Listed available' },
  { name: 'Graphics', value: pc => pc.gpu || 'Not listed' },
  { name: 'Processor', value: pc => pc.cpu || 'Not listed' },
  { name: 'Memory', value: pc => pc.ram || 'Not listed' },
  { name: 'Storage', value: pc => pc.storage || 'Not listed' },
  { name: 'Condition', value: pc => conditionLabel(pc.condition) },
  { name: 'Type', value: pc => pc.formFactor === 'laptop' ? 'Laptop' : 'Desktop' },
];

type ComparisonProps = { products: ListedProduct[]; remove: (id: string) => void; clear: () => void };

export default function ComparisonTray({ products, remove, clear }: ComparisonProps) {
  const status = products.length + ' of ' + MAX_COMPARE + ' selected.';
  if (!products.length) return <div id="compare-pcs"><p className="sr-only" role="status">{status}</p></div>;
  return <section className="agency-section" id="compare-pcs" aria-labelledby="compare-heading">
    <div className="agency-heading">
      <div>
        <h2 id="compare-heading">Compare your PCs</h2>
        <p role="status">{status} {products.length < 2 && 'Add another PC to see the differences.'}</p>
      </div>
      <button className="agency-link" type="button" onClick={clear}>Clear comparison</button>
    </div>
    <div className="agency-table-scroll" tabIndex={0} role="region" aria-label="PC comparison table">
      <table className="agency-compare">
        <caption className="sr-only">Listed prices and specifications</caption>
        <thead><tr>
          <th scope="col">Specification</th>
          {products.map(pc => <th key={pc.id} scope="col">
            <Link to={productPath(pc)}>{pc.title}</Link>
            <button type="button" className="agency-link" aria-label={'Remove ' + pc.title + ' from comparison'} onClick={() => remove(pc.id)}>Remove</button>
          </th>)}
        </tr></thead>
        <tbody>
          {fields.map(field => <tr key={field.name}>
            <th scope="row">{field.name}</th>
            {products.map(pc => <td key={pc.id}>{field.value(pc)}</td>)}
          </tr>)}
          <tr><th scope="row">Details</th>{products.map(pc => <td key={pc.id}>
            <Link className="agency-link" to={productPath(pc)}>View PC <ArrowRight size={15} aria-hidden="true" /></Link>
          </td>)}</tr>
        </tbody>
      </table>
    </div>
    <p className="agency-small">Confirm availability, warranty and game performance with the shop.</p>
    <div className="agency-actions">
      <a className="agency-link" href="#inventory"><ArrowUp size={16} aria-hidden="true" />Back to PCs</a>
      <a className="agency-link" href={siteConfig.phoneHref}>Call for help choosing</a>
    </div>
  </section>;
}
