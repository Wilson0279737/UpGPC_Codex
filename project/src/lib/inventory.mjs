// Only systems the shop currently offers belong in the public catalog.
export function visibleProducts(products) {
  const rank = { available: 0, reserved: 1 };
  return products.filter(product => Object.hasOwn(rank, product.status))
    .sort((a, b) => rank[a.status] - rank[b.status] || a.title.localeCompare(b.title));
}

// Sold listings are a separate public archive, never current stock.
export function soldProducts(products) {
  return products.filter(product => product.status === 'sold')
    .sort((a, b) => a.title.localeCompare(b.title));
}

// Compare each search term against a single field, ignoring common hardware
// formatting differences such as RTX4070, i7-14700F and 32 GB.
const normalizeSpec = text => text.toLowerCase().replace(/[\s\-–—]+/g, '');
function matchesQuery(query) {
  const terms = query.trim().split(/\s+/).map(normalizeSpec).filter(Boolean);
  return product => {
    if (!terms.length) return true;
    const fields = [product.title, product.description, product.cpu, product.gpu,
      product.ram, product.storage, product.brand, product.formFactor || 'desktop']
      .filter(Boolean).map(normalizeSpec);
    return terms.every(term => fields.some(field => field.includes(term)));
  };
}

// Categories follow the listing copy. Untagged PCs remain in the full catalog.
function matchesCategory(product, type) {
  if (type === 'all') return true;
  const copy = product.title + ' ' + (product.description || '');
  return type === 'gaming' ? /\bgaming\b/i.test(product.title) || /\bgaming (pc|desktop|laptop|computer)\b/i.test(product.description)
    : type === 'everyday' && /\b(everyday|workstation|office pc)\b/i.test(copy);
}

export function searchSoldProducts(products, { query = '', formFactor = 'all', sort = 'title' } = {}) {
  const matchesText = matchesQuery(query);
  const matches = soldProducts(products).filter(product =>
    (formFactor === 'all' || (product.formFactor || 'desktop') === formFactor)
    && matchesText(product));
  if (sort === 'price-low' || sort === 'price-high') matches.sort((a, b) => {
    const aHasPrice = typeof a.price === 'number';
    const bHasPrice = typeof b.price === 'number';
    if (aHasPrice !== bHasPrice) return aHasPrice ? -1 : 1;
    return aHasPrice ? (a.price - b.price) * (sort === 'price-low' ? 1 : -1) : 0;
  });
  return matches;
}

export function searchProducts(products, { query = '', availability = 'all', type = 'all', sort = 'availability' } = {}) {
  const matchesText = matchesQuery(query);
  const matches = visibleProducts(products).filter(product =>
    matchesCategory(product, type)
    && (availability === 'all' || product.status === availability)
    && matchesText(product));
  if (sort === 'price-low' || sort === 'price-high') matches.sort((a, b) => {
    const aHasPrice = typeof a.price === 'number';
    const bHasPrice = typeof b.price === 'number';
    if (aHasPrice !== bHasPrice) return aHasPrice ? -1 : 1;
    return aHasPrice ? (a.price - b.price) * (sort === 'price-low' ? 1 : -1) : 0;
  });
  return matches;
}
