import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { getPageSeo, renderPageHead } from '../config/seo';
import { useStoreInventory } from '../config/storeInventory';

/** Keep client navigation in sync with the metadata delivered in the HTML. */
export default function SeoManager() {
  const { inventory } = useStoreInventory();
  const location = useLocation();
  useEffect(() => {
    const metadata = getPageSeo(location.pathname, { products: inventory });
    const template = document.createElement('template');
    template.innerHTML = renderPageHead(metadata);
    document.title = metadata.title;
    for (const element of template.content.children) {
      if (element.tagName === 'TITLE') continue;
      const selector = element.tagName === 'META'
        ? `meta[${element.hasAttribute('name') ? 'name' : 'property'}="${element.getAttribute('name') || element.getAttribute('property')}"]`
        : element.tagName === 'LINK' ? 'link[rel="canonical"]' : 'script[data-seo="structured-data"]';
      document.head.querySelector(selector)?.remove();
      document.head.appendChild(element.cloneNode(true));
    }
    if (!metadata.canonical) {
      document.head.querySelector('link[rel="canonical"]')?.remove();
      document.head.querySelector('meta[property="og:url"]')?.remove();
    }
    if (!metadata.structuredData) document.head.querySelector('script[data-seo="structured-data"]')?.remove();
  }, [location.pathname, inventory]);
  return null;
}
