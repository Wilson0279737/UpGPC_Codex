import StockCount from './StockCount';
import ComparisonTray from './ComparisonTray';
import { comparisonProducts, toggleComparison, MAX_COMPARE } from '../lib/compare.mjs';
import { ArrowDown, ArrowUpRight, ChevronDown, Columns2, Gamepad2, LayoutGrid, Monitor, Search, SearchX, SlidersHorizontal, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { formatPcPrice, type ListedProduct } from '../config/inventory';
import { useStoreInventory } from '../config/storeInventory';
import { searchProducts } from '../lib/inventory.mjs';
import { siteConfig, siteContent } from '../config/site';
import ProductCard from './ProductCard';
import ProductDetailsDialog from './ProductDetailsDialog';

const availabilityOptions = ['all', 'available', 'reserved'];
const sortOptions = ['availability', 'price-low', 'price-high'];
const budgetOptions = ['500', '1000', '1500', '2500'];
const categories = [
  { value: 'all', label: 'All PCs', Icon: LayoutGrid },
  { value: 'gaming', label: 'Gaming', Icon: Gamepad2 },
  { value: 'everyday', label: 'Everyday', Icon: Monitor },
];

export default function ProductInventory() {
  const { inventory, facebookCheckedAt } = useStoreInventory();
  const hasReserved = inventory.some(pc => pc.status === 'reserved');
  const [params] = useSearchParams();
  const searchRef = useRef<HTMLInputElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  // Keep selections in the shop URL so Back and share links restore them.
  const compared = comparisonProducts(inventory, params.getAll('compare'));
  const comparison = compared.map(pc => pc.id);
  const setComparison = (ids:string[]) => {
    const next = new URLSearchParams(params);
    next.delete('compare');
    for (const id of ids) next.append('compare', id);
    void navigate({ search: next.toString(), hash: location.hash }, { replace: true, preventScrollReset: true });
  };
  const toggle = (id:string) => setComparison(toggleComparison(comparison,id,inventory.map(pc=>pc.id)));
  const query = (params.get('q') || '').slice(0, 120);
  const availability = availabilityOptions.includes(params.get('stock') || '') ? params.get('stock')! : 'all';
  const sort = sortOptions.includes(params.get('sort') || '') ? params.get('sort')! : 'availability';
  const budget = budgetOptions.includes(params.get('budget') || '') ? params.get('budget')! : 'all';
  const category = categories.find(item => item.value === params.get('type'))?.value || 'all';
  const selectedId = params.get('pc') || (location.hash.startsWith('#pc-') ? location.hash.slice(4) : '');
  const selected = inventory.find(pc => selectedId === pc.id);
  const openDetails = (pc: ListedProduct) => {
    const next = new URLSearchParams(params);
    next.set('pc', pc.id);
    void navigate({ search: next.toString(), hash: location.hash }, { state: { pcDialog: true }, preventScrollReset: true });
  };
  const closeDetails = () => {
    if (location.state?.pcDialog) { void navigate(-1); return; }
    const next = new URLSearchParams(params);
    next.delete('pc');
    void navigate({ search: next.toString(), hash: location.hash.startsWith('#pc-') ? '#inventory' : location.hash }, { replace: true, preventScrollReset: true });
  };
  const products = searchProducts(inventory, { query, availability, sort, type: category }).filter(pc => budget === 'all' || (typeof pc.price === 'number' && pc.price <= Number(budget)));
  // Preview the next matching PC without adding a new history entry per step.
  const currentIndex = selected ? products.indexOf(selected) : -1;
  const preview = (direction: number) => {
    const next = new URLSearchParams(params);
    const target = products[(currentIndex + direction + products.length) % products.length];
    next.set('pc', target.id);
    void navigate({ search: next.toString(), hash: location.hash }, { replace: true, state: location.state, preventScrollReset: true });
  };
  const hasFilters = availability !== 'all' || sort !== 'availability' || budget !== 'all';
  const [showFilters, setShowFilters] = useState(hasFilters);
  const filtered = Boolean(query || category !== 'all' || availability !== 'all' || sort !== 'availability' || budget !== 'all');
  const updateFilter = (key: string, value: string, defaultValue = 'all') => {
    const next = new URLSearchParams(params);
    if (!value || value === defaultValue) next.delete(key); else next.set(key, value);
    void navigate({ search: next.toString(), hash: location.hash }, { replace: true, preventScrollReset: true });
  };
  const resetFilters = () => {
    const next = new URLSearchParams(params);
    searchRef.current?.focus();
    ['q', 'stock', 'sort', 'budget', 'type'].forEach(key => next.delete(key));
    void navigate({ search: next.toString(), hash: location.hash }, { replace: true, preventScrollReset: true });
  };
  return <section id="inventory" className="studio-inventory" aria-labelledby="inventory-title">
    <div className="studio-container">
      {inventory.length === 0 ? <div className="inventory-empty">
        <Monitor size={32} aria-hidden="true" /><h2>Let’s find your next PC.</h2><p>{siteContent.inventory.emptyMessage}</p>
        <a className="pc-action pc-action--primary" href={siteConfig.phoneHref}>Call about current PCs<ArrowUpRight size={18} aria-hidden="true" /></a>
      </div> : <>
        <div className="inventory-toolbar">
          <div className="inventory-browse">
            <div className="inventory-types" role="group" aria-label="PC category">
              {categories.map(({ value, label, Icon }) =>
                <button key={value} type="button" aria-pressed={category === value} onClick={() => updateFilter('type', value)}>
                  <Icon size={18} aria-hidden="true" />{label}
                </button>
              )}
            </div>
            <div className="inventory-result" role="status" aria-atomic="true">
              <StockCount count={products.length} /> {products.length === 1 ? 'result' : 'results'}
            </div>
          </div>
          <div className="inventory-controls">
            <div className="inventory-search">
              <Search size={19} aria-hidden="true" />
              <input ref={searchRef} type="search" aria-label="Search current PCs" maxLength={120} value={query}
                onChange={event => updateFilter('q', event.target.value, '')} placeholder="Search PCs or parts" autoComplete="off" spellCheck={false} autoCapitalize="none" />
              {query && <button type="button" aria-label="Clear PC search" onClick={() => {
                searchRef.current?.focus();
                updateFilter('q', '', '');
              }}>Clear</button>}
            </div>
            <button className="inventory-filter-toggle" type="button" aria-controls="inventory-filters" aria-expanded={showFilters} onClick={() => setShowFilters(previous => !previous)}>
              <SlidersHorizontal size={17} aria-hidden="true" />Filters{hasFilters ? ' •' : ''}
            </button>
          </div>
          <div id="inventory-filters" hidden={!showFilters} className="inventory-controls inventory-filters">
            <label className="inventory-sort"><span>Budget</span>
              <select value={budget} onChange={event => updateFilter('budget', event.target.value)}>
                <option value="all">Any budget</option>
                {budgetOptions.map(limit => <option key={limit} value={limit}>Up to {formatPcPrice(Number(limit))}</option>)}
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </label>
            <label className="inventory-sort"><span>Sort by</span>
              <select value={sort} onChange={event => updateFilter('sort', event.target.value, 'availability')}>
                <option value="availability">Availability</option><option value="price-low">Lowest price</option><option value="price-high">Highest price</option>
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </label>
            {(hasReserved || availability !== 'all') && <label className="inventory-sort inventory-stock"><span>Stock</span>
              <select value={availability} onChange={event => updateFilter('stock', event.target.value)}>
                <option value="all">All stock</option><option value="available">Available</option><option value="reserved">Reserved</option>
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </label>}
          </div>
        </div>
        {(filtered || compared.length > 0) && <div className="inventory-tools">
          {filtered && <button type="button" onClick={resetFilters}>Reset filters <X size={15} aria-hidden="true" /></button>}
          {compared.length > 0 && <a href="#compare-pcs"><Columns2 size={16} aria-hidden="true" />Compare PCs ({compared.length}/{MAX_COMPARE}) <ArrowDown size={15} aria-hidden="true" /></a>}
        </div>}
        {products.length === 0 ? <div className="inventory-empty"><SearchX size={32} aria-hidden="true" /><h2>No PCs match these filters.</h2><button type="button" className="pc-action pc-action--primary" onClick={resetFilters}>Show all current PCs</button></div>
          : <div className="pc-grid">{products.map(product => <ProductCard key={product.id} product={product} onDetails={openDetails} onCompare={()=>toggle(product.id)} compared={comparison.includes(product.id)} compareDisabled={compared.length>=MAX_COMPARE&&!comparison.includes(product.id)} />)}</div>}
        <ComparisonTray products={compared} remove={toggle} clear={()=>setComparison([])} />
        {facebookCheckedAt && <p className="mt-4 text-sm text-slate-600">Latest Marketplace update <time dateTime={facebookCheckedAt}>{new Date(facebookCheckedAt).toLocaleString()}</time></p>}
        <p className="inventory-footnote"><a href={siteConfig.phoneHref}>Ask about a custom build<ArrowUpRight size={14} aria-hidden="true" /></a></p>
      </>}
    </div>
    {selected && <ProductDetailsDialog product={selected} onClose={closeDetails}
      navigation={currentIndex >= 0 && products.length > 1 ? { currentIndex, count: products.length, preview } : undefined} />}
  </section>;
}
