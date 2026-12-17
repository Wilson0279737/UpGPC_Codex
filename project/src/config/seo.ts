import { inventory, soldInventory, productPath, formatPcPrice, type ListedProduct } from './inventory';
import { servicePages } from './services';
import { siteConfig, siteContent } from './site';
import servicesContent from '../content/services.json';

type StructuredData = Record<string, unknown>;
export type PageSeo = {
  pathname: string;
  title: string;
  description: string;
  image: string;
  imageAlt: string;
  canonical?: string;
  robots: string;
  status: 200 | 404;
  structuredData?: StructuredData;
};
export type PublicPageEntry = { pathname: string; lastmod?: string };
const origin = siteConfig.siteUrl.replace(/\/$/, '');
const businessId = `${origin}/#business`;
const websiteId = `${origin}/#website`;
export const absoluteUrl = (path: string) => new URL(path, `${origin}/`).href;
export const normalizePathname = (pathname: string) => pathname.replace(/\/+$/, '') || '/';
const validDate = (value?: string) => value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : undefined;

/** Canonical public pages, rebuilt from the storefront's existing CMS catalog. */
export function publicPageEntries(): PublicPageEntry[] {
  return [
    ...['/', '/products', '/services', '/about', '/contact', '/visit', '/policies', '/experience'].map(pathname => ({ pathname })),
    ...servicePages.map(service => ({ pathname: `/services/${service.slug}` })),
    ...inventory.map(product => ({ pathname: productPath(product), lastmod: validDate(product.updatedAt) })),
  ];
}

/** Sold URLs still serve visitors, but do not belong in the current-stock sitemap. */
export function renderedPageEntries(): PublicPageEntry[] {
  return [...publicPageEntries(), ...soldInventory.map(product => ({ pathname: productPath(product) })), { pathname: '/account' }];
}

function businessGraph(): StructuredData[] {
  return [{
    '@type': 'ElectronicsStore',
    '@id': businessId,
    name: siteConfig.name,
    alternateName: 'Upgrade Gaming PCs + Computer Repair',
    url: `${origin}/`,
    description: `Gaming PCs, custom systems, computer repairs, upgrades and trade-ins in ${siteConfig.city}, Michigan. ${siteContent.home.description}`,
    image: absoluteUrl(siteConfig.defaultSocialImagePath),
    logo: absoluteUrl(siteConfig.logoPath),
    telephone: siteConfig.phoneHref.slice(4),
    email: siteConfig.email,
    sameAs: [siteConfig.facebookUrl].filter(Boolean),
    hasMap: siteConfig.googleMapsUrl,
    address: {
      '@type': 'PostalAddress',
      streetAddress: siteConfig.streetAddress,
      addressLocality: siteConfig.city,
      addressRegion: siteConfig.state,
      postalCode: siteConfig.postalCode,
      addressCountry: 'US',
    },
    openingHoursSpecification: siteConfig.openingHours.map(schedule => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: schedule.days.map(day => `https://schema.org/${day}`),
      opens: schedule.opens,
      closes: schedule.closes,
    })),
  }, {
    '@type': 'WebSite',
    '@id': websiteId,
    url: `${origin}/`,
    name: siteConfig.name,
    publisher: { '@id': businessId },
  }];
}

function productSchema(product: ListedProduct, pageUrl: string): StructuredData {
  const conditions = { new: 'NewCondition', used: 'UsedCondition', refurbished: 'RefurbishedCondition' };
  const condition = product.condition ? `https://schema.org/${conditions[product.condition]}` : undefined;
  return {
    '@type': 'Product',
    '@id': `${pageUrl}#product`,
    name: product.title,
    description: product.description,
    url: pageUrl,
    sku: product.id,
    ...(product.image ? { image: absoluteUrl(product.image) } : {}),
    ...(product.brand ? { brand: { '@type': 'Brand', name: product.brand } } : {}),
    ...(condition ? { itemCondition: condition } : {}),
    additionalProperty: (['cpu', 'gpu', 'ram', 'storage'] as const)
      .filter(key => Boolean(product[key]))
      .map(key => ({ '@type': 'PropertyValue', name: key === 'storage' ? 'Storage' : key.toUpperCase(), value: product[key] })),
    // An archived sale is not a current offer. Unknown prices are never made up.
    ...(product.status !== 'sold' && typeof product.price === 'number' ? {
      offers: {
        '@type': 'Offer',
        url: pageUrl,
        price: product.price,
        priceCurrency: 'USD',
        availability: `https://schema.org/${product.status === 'available' ? 'InStock' : 'OutOfStock'}`,
        ...(condition ? { itemCondition: condition } : {}),
        seller: { '@id': businessId },
      },
    } : {}),
    mainEntityOfPage: { '@id': `${pageUrl}#webpage` },
  };
}

export function getPageSeo(path: string, options: { preview?: boolean; products?: ListedProduct[] } = {}): PageSeo {
  const pathname = normalizePathname(path);
  const preview = options.preview ?? import.meta.env.VITE_SITE_NOINDEX === 'true';
  const product = [...(options.products ?? inventory), ...soldInventory].find(item => productPath(item) === pathname);
  const unavailable = !product && inventory.some(item => productPath(item) === pathname);
  const service = servicePages.find(item => `/services/${item.slug}` === pathname);
  const basics: Record<string, { title: string; description: string; image?: string; imageAlt?: string }> = {
    '/': {
      title: `Gaming PCs & Computer Repair in ${siteConfig.city}`,
      description: siteContent.home.description,
      image: siteContent.home.image,
      imageAlt: siteContent.home.imageAlt,
    },
    '/products': { title: `Gaming PCs for Sale in ${siteConfig.city}`, description: siteContent.inventory.description, image: '/optimized/hero-products-collage.jpg' },
    '/services': { title: `Computer Repairs, Upgrades & Trade-ins in ${siteConfig.city}`, description: servicesContent.description, image: '/optimized/storefront-interior.jpg' },
    '/about': { title: `Our Gaming PC Shop in ${siteConfig.city}`, description: siteContent.about.description, image: '/optimized/about-hero-main.jpg' },
    '/contact': { title: `Contact ${siteConfig.name}`, description: siteContent.contact.description, image: '/optimized/hero-storefront-entry.jpg' },
    '/visit': { title: `Try Gaming PCs in ${siteConfig.city} — Play Before You Pay`, description: `Visit ${siteConfig.name} at ${siteConfig.address}. ${siteConfig.hoursNote}`, image: '/optimized/storefront-interior.jpg' },
    '/policies': { title: 'PC Warranty, Repairs, Trade-ins & Pickup Information', description: `Read the shop’s current warranty, repair, trade-in, pickup and shipping information. ${siteContent.policies.warranty}` },
    '/experience': { title: 'Gaming PC Buying Guide for First-Time Buyers', description: `Learn how to choose and compare gaming PCs, understand components, and try a PC in person at ${siteConfig.name} in ${siteConfig.city}.` },
    '/account': { title: 'Your Account and Saved PCs', description: 'Sign in to keep your PC shortlist together. Browsing and contacting the shop do not require an account.' },
  };
  const meta = product ? {
    title: `${product.status === 'sold' ? 'Sold: ' : ''}${product.title}`,
    description: `${product.description} ${product.status === 'sold' ? 'Previously sold; no longer available.' : `${formatPcPrice(product.price)}. ${product.status === 'reserved' ? 'Reserved; contact the shop about availability.' : `Available at our ${siteConfig.city} showroom.`}`}`,
    image: product.image,
    imageAlt: product.imageAlt || product.title,
  } : unavailable ? {
    title: 'PC listing unavailable',
    description: 'This PC is not currently listed. Browse available PCs or contact the shop about similar systems.',
  } : service ? {
    title: service.title,
    description: service.description,
    image: '/optimized/storefront-interior.jpg',
    imageAlt: `Inside ${siteConfig.name}`,
  } : basics[pathname];
  const found = Boolean(meta);
  const indexable = found && !unavailable && pathname !== '/account' && product?.status !== 'sold';
  const title = `${meta?.title || 'Page Not Found'} | ${siteConfig.name}`;
  const description = meta?.description || `This page could not be found. Browse current PCs, services, or contact ${siteConfig.name}.`;
  const image = absoluteUrl(meta?.image || siteConfig.defaultSocialImagePath);
  const imageAlt = meta?.imageAlt || `${siteConfig.name} in ${siteConfig.city}, Michigan`;
  const pageUrl = absoluteUrl(pathname);
  const graph = found && pathname !== '/account' ? businessGraph() : [];
  if (graph.length) {
    graph.push({
      '@type': pathname === '/contact' ? 'ContactPage' : pathname === '/about' ? 'AboutPage' : ['/products', '/services'].includes(pathname) ? 'CollectionPage' : 'WebPage',
      '@id': `${pageUrl}#webpage`,
      name: title,
      description,
      url: pageUrl,
      isPartOf: { '@id': websiteId },
      about: { '@id': businessId },
      primaryImageOfPage: { '@type': 'ImageObject', url: image },
      ...(product ? { mainEntity: { '@id': `${pageUrl}#product` } } : service ? { mainEntity: { '@id': `${pageUrl}#service` } } : {}),
    });
    if (product) graph.push(productSchema(product, pageUrl));
    if (service) graph.push({
      '@type': 'Service',
      '@id': `${pageUrl}#service`,
      name: service.title,
      serviceType: service.title,
      description: service.description,
      url: pageUrl,
      provider: { '@id': businessId },
      areaServed: { '@type': 'City', name: siteConfig.city },
    });
    if (product || service) graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: product ? 'PCs' : 'Services', item: absoluteUrl(product ? '/products' : '/services') },
        { '@type': 'ListItem', position: 3, name: product?.title || service?.title, item: pageUrl },
      ],
    });
  }
  return {
    pathname, title, description, image, imageAlt,
    canonical: found && pathname !== '/account' ? pageUrl : undefined,
    robots: preview ? 'noindex,nofollow' : indexable ? 'index,follow' : 'noindex,follow',
    status: found ? 200 : 404,
    structuredData: graph.length ? { '@context': 'https://schema.org', '@graph': graph } : undefined,
  };
}

export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
export const safeJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

/** Build output and client navigation use these exact metadata definitions. */
export function renderPageHead(meta: PageSeo): string {
  const tags = [
    `<title>${escapeHtml(meta.title)}</title>`,
    `<meta name="description" content="${escapeHtml(meta.description)}" />`,
    `<meta name="robots" content="${meta.robots}" />`,
    '<meta property="og:type" content="website" />',
    `<meta property="og:site_name" content="${escapeHtml(siteConfig.name)}" />`,
    `<meta property="og:title" content="${escapeHtml(meta.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(meta.description)}" />`,
    `<meta property="og:image" content="${escapeHtml(meta.image)}" />`,
    `<meta property="og:image:alt" content="${escapeHtml(meta.imageAlt)}" />`,
    '<meta property="og:locale" content="en_US" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${escapeHtml(meta.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(meta.description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(meta.image)}" />`,
    `<meta name="twitter:image:alt" content="${escapeHtml(meta.imageAlt)}" />`,
  ];
  if (meta.canonical) tags.push(`<link rel="canonical" href="${escapeHtml(meta.canonical)}" />`, `<meta property="og:url" content="${escapeHtml(meta.canonical)}" />`);
  if (meta.structuredData) tags.push(`<script type="application/ld+json" data-seo="structured-data">${safeJson(meta.structuredData)}</script>`);
  return tags.join('\n    ');
}
