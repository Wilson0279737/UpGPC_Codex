import { Link } from 'react-router-dom';
import { formatPcPrice, productPath, conditionLabel, type ListedProduct } from '../config/inventory';
import { siteConfig } from '../config/site';
import { MAX_COMPARE } from '../lib/compare.mjs';
const fields: {name:string; value:(pc:ListedProduct)=>string}[]=[
 {name:'Price',value:pc=>formatPcPrice(pc.price)},
 {name:'Stock',value:pc=>pc.status==='reserved'?'Reserved':'Listed available'},
 {name:'Graphics',value:pc=>pc.gpu||'Not listed'},
 {name:'Processor',value:pc=>pc.cpu||'Not listed'},
 {name:'Memory',value:pc=>pc.ram||'Not listed'},
 {name:'Storage',value:pc=>pc.storage||'Not listed'},
 {name:'Condition',value:pc=>conditionLabel(pc.condition)},
 {name:'Type',value:pc=>pc.formFactor==='laptop'?'Laptop':'Desktop'}
];
export default function ComparisonTray({products,remove,clear}:{products:ListedProduct[];remove:(id:string)=>void;clear:()=>void}){
 return <section className="agency-section" id="compare-pcs" aria-labelledby="compare-heading"><div className="agency-heading"><div><p className="agency-kicker">Compare the facts</p><h2 id="compare-heading">Compare your PCs</h2><p>Select up to {MAX_COMPARE} current PCs. No account required.</p></div>{products.length>0&&<button className="agency-link" type="button" onClick={clear}>Clear comparison</button>}</div><p role="status">{products.length} of {MAX_COMPARE} selected. {products.length<2?'Choose two or more PCs to compare.':'Compare listed specifications.'}</p>
 {products.length>0&&<div className="agency-table-scroll" tabIndex={0} role="region" aria-label="PC comparison table"><table className="agency-compare"><caption className="sr-only">Actual listed prices and specifications</caption><thead><tr><th scope="col">Specification</th>{products.map(pc=><th key={pc.id} scope="col"><Link to={productPath(pc)}>{pc.title}</Link><button type="button" className="agency-link" aria-label={'Remove '+pc.title+' from comparison'} onClick={()=>remove(pc.id)}>Remove</button></th>)}</tr></thead><tbody>{fields.map(field=><tr key={field.name}><th scope="row">{field.name}</th>{products.map(pc=><td key={pc.id}>{field.value(pc)}</td>)}</tr>)}<tr><th scope="row">Details</th>{products.map(pc=><td key={pc.id}><Link className="agency-link" to={productPath(pc)}>View PC</Link></td>)}</tr></tbody></table></div>}
 <p className="agency-small">Scroll the table on a small screen. Prices and specs come from the catalog, not estimated benchmarks. Confirm availability, warranty and game performance with the shop.</p><a className="agency-link" href={siteConfig.phoneHref}>Need help choosing? Call the shop ↗</a></section>;
}
