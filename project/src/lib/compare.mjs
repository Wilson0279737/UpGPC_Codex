export const MAX_COMPARE = 3;
export function comparisonProducts(products, ids) {
  return [...new Set(ids)].map(id => products.find(pc => pc.id === id && ['available','reserved'].includes(pc.status))).filter(Boolean).slice(0, MAX_COMPARE);
}
export function toggleComparison(ids, id, allowedIds) {
  const current = [...new Set(ids)].filter(value => allowedIds.includes(value)).slice(0, MAX_COMPARE);
  if (!allowedIds.includes(id)) return current;
  return current.includes(id) ? current.filter(value => value !== id) : current.length < MAX_COMPARE ? [...current, id] : current;
}
