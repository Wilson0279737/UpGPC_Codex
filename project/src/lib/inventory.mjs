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

// Accept common punctuation and spacing differences, even within part numbers.
const normalizeSpec = text => text.toLowerCase().replace(/[^a-z0-9]/g, '');

// One typo, missed key or swapped pair in an ordinary word. Never guess a
// model number, capacity or short acronym (e.g. GTX versus RTX).
function closeWord(a, b) {
  if (Math.abs(a.length - b.length) > 1 || b.length < 5 || !/^[a-z]+$/.test(b)) return false;
  if (a.length < b.length) return closeWord(b, a);
  let i = 0;
  while (i < b.length && a[i] === b[i]) i++;
  if (a.length !== b.length) return a.slice(i + 1) === b.slice(i);
  return a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

function matchesQuery(query) {
  const terms = query.trim()
    .replace(/(\d)\s+(ti|xt|xtx|super|gb|tb|mb)\b/gi, '$1$2')
    .split(/\s+/).map(normalizeSpec).filter(Boolean);
  return product => {
    if (!terms.length) return true;
    const raw = [product.title, product.description, product.cpu, product.gpu,
      product.ram, product.storage, product.brand, product.formFactor || 'desktop'].filter(Boolean);
    const fields = raw.map(normalizeSpec);
    let words;
    return terms.every(term => {
      // A search for 8 GB must not pick up 128 GB.
      if (/^\d/.test(term)) {
        const numeric = new RegExp('(?:^|[^0-9])' + term);
        return raw.some(field => numeric.test(field.toLowerCase().replace(/(\d)[\s-]+(?=[a-z])/gi, '$1')));
      }
      if (fields.some(field => field.includes(term))) return true;
      if (!/^[a-z]{5,}$/.test(term)) return false;
      words ??= raw.join(' ').toLowerCase().split(/[^a-z0-9]+/);
      return words.some(word => closeWord(term, word));
    });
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
