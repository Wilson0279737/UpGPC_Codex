import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { siteConfig } from '../config/site';

const businessDescription =
  'Local gaming PC shop in Swartz Creek for buying gaming computers, repairing or upgrading a gaming PC, trade-ins, and in-store testing before you buy.';

const routeMeta: Record<
  string,
  {
    description: string;
    image?: string;
    imageAlt?: string;
    title: string;
  }
> = {
  '/': {
    title: 'Gaming PCs in Swartz Creek | Buy, Trade In, Repair',
    description:
      'Shop gaming PCs in Swartz Creek, test systems before you buy a gaming computer, ask about gaming PC repair and upgrades, and explore local trade-in options for the setup you want to sell.',
    image: '/optimized/hero-storefront-dusk.jpg',
    imageAlt: 'Upgrade Gaming PCs storefront in Swartz Creek at dusk',
  },
  '/services': {
    title: 'Gaming PC Repair, Upgrades, and Trade-Ins in Swartz Creek',
    description:
      'Need to repair or upgrade your gaming PC? Get local diagnostics, hardware repair, performance upgrades, and trade-in guidance in Swartz Creek if you are ready to move on from your current setup.',
    image: '/optimized/storefront-interior.jpg',
    imageAlt: 'Inside the Upgrade Gaming PCs shop in Swartz Creek',
  },
  '/products': {
    title: 'Buy a Gaming Computer in Swartz Creek',
    description:
      'Buy a gaming computer locally at Upgrade Gaming PCs. Browse available gaming PCs and everyday desktops, compare options in person, and shop with a 90 day free warranty.',
    image: '/optimized/hero-products-collage.jpg',
    imageAlt: 'Gaming PCs and computer equipment at Upgrade Gaming PCs',
  },
  '/about': {
    title: 'Local Gaming PC Shop in Swartz Creek',
    description:
      'Upgrade Gaming PCs is a local gaming PC shop in Swartz Creek where you can buy, test, repair, or upgrade a gaming computer with real in-person help.',
    image: '/optimized/about-hero-main.jpg',
    imageAlt: 'The people behind Upgrade Gaming PCs in Swartz Creek',
  },
  '/contact': {
    title: 'Contact Our Swartz Creek Gaming PC Shop',
    description:
      'Contact Upgrade Gaming PCs about buying a gaming computer, gaming PC repair, upgrades, trade-ins, and local showroom availability in Swartz Creek.',
    image: '/optimized/hero-storefront-entry.jpg',
    imageAlt: 'Entrance to the Upgrade Gaming PCs showroom in Swartz Creek',
  },
  '/account': {
    title: 'Your Account and Saved PCs',
    description: 'Sign in to save gaming PCs and keep your shortlist together.',
  },
  '/account/orders': {
    title: 'My Orders and Bills',
    description: 'View saved custom PC orders, bills, and confirmed payments.',
  },
  '/custom-build': {
    title: 'Build Your Custom Gaming PC',
    description: 'Configure a gaming PC, compare parts, and request a quote for pickup or shipping.',
  },
  '/custom-build/order': {
    title: 'Your Custom PC Order',
    description: 'Review your custom gaming PC quote and build progress.',
  },
  '/custom-build/checkout': {
    title: 'Custom PC Checkout',
    description: 'Pay the deposit or balance for an accepted custom PC quote.',
  },
  '/custom-build/manage': {
    title: 'Manage Custom PC Orders',
    description: 'Staff access to custom gaming PC orders.',
  },
  '/policies': {
    title: 'Order Terms, Limited Warranty and Privacy',
    description: 'Read the custom build order terms, limited warranty, and privacy notice.',
  },
};

const toAbsoluteUrl = (path: string) => new URL(path, siteConfig.siteUrl).toString();

const setMetaTag = (selector: string, attributes: Record<string, string>, content: string) => {
  let tag = document.head.querySelector<HTMLMetaElement>(selector);

  if (!tag) {
    tag = document.createElement('meta');
    Object.entries(attributes).forEach(([name, value]) => {
      tag?.setAttribute(name, value);
    });
    document.head.appendChild(tag);
  }

  tag.setAttribute('content', content);
};

const SeoManager = () => {
  const location = useLocation();

  useEffect(() => {
    const pathname = location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
    const meta = routeMeta[pathname] ?? { title: 'Page Not Found', description: 'Find your way back to Upgrade Gaming PCs.' };
    const indexable = Boolean(routeMeta[pathname]) && !['/account', '/account/orders', '/custom-build/order', '/custom-build/checkout', '/custom-build/manage'].includes(pathname);
    const pageTitle = `${meta.title} | ${siteConfig.name}`;
    const pageUrl = new URL(pathname, siteConfig.siteUrl).toString();
    const imageUrl = toAbsoluteUrl(meta.image ?? siteConfig.defaultSocialImagePath);
    const imageAlt = meta.imageAlt ?? 'Upgrade Gaming PCs in Swartz Creek, Michigan';
    const logoUrl = toAbsoluteUrl(siteConfig.logoPath);

    document.title = pageTitle;

    setMetaTag('meta[name="description"]', { name: 'description' }, meta.description);
    setMetaTag('meta[name="robots"]', { name: 'robots' }, indexable ? 'index,follow' : 'noindex,follow');
    setMetaTag('meta[name="theme-color"]', { name: 'theme-color' }, '#050c20');
    setMetaTag('meta[property="og:type"]', { property: 'og:type' }, 'website');
    setMetaTag('meta[property="og:site_name"]', { property: 'og:site_name' }, siteConfig.name);
    setMetaTag('meta[property="og:title"]', { property: 'og:title' }, pageTitle);
    setMetaTag('meta[property="og:description"]', { property: 'og:description' }, meta.description);
    if (indexable) setMetaTag('meta[property="og:url"]', { property: 'og:url' }, pageUrl);
    else document.head.querySelector('meta[property="og:url"]')?.remove();
    setMetaTag('meta[property="og:image"]', { property: 'og:image' }, imageUrl);
    setMetaTag('meta[property="og:image:alt"]', { property: 'og:image:alt' }, imageAlt);
    setMetaTag('meta[property="og:locale"]', { property: 'og:locale' }, 'en_US');
    setMetaTag('meta[name="twitter:card"]', { name: 'twitter:card' }, 'summary_large_image');
    setMetaTag('meta[name="twitter:title"]', { name: 'twitter:title' }, pageTitle);
    setMetaTag('meta[name="twitter:description"]', { name: 'twitter:description' }, meta.description);
    setMetaTag('meta[name="twitter:image"]', { name: 'twitter:image' }, imageUrl);
    setMetaTag('meta[name="twitter:image:alt"]', { name: 'twitter:image:alt' }, imageAlt);

    let canonicalTag = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    let structuredDataTag = document.head.querySelector<HTMLScriptElement>('script[data-seo="local-business"]');

    if (!indexable) {
      canonicalTag?.remove();
      structuredDataTag?.remove();
      return;
    }

    if (!canonicalTag) {
      canonicalTag = document.createElement('link');
      canonicalTag.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalTag);
    }

    canonicalTag.setAttribute('href', pageUrl);

    const structuredData = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'ComputerStore',
          '@id': `${siteConfig.siteUrl}/#business`,
          name: siteConfig.name,
          url: siteConfig.siteUrl,
          image: toAbsoluteUrl(siteConfig.defaultSocialImagePath),
          logo: logoUrl,
          description: businessDescription,
          telephone: siteConfig.phoneHref.slice(4),
          email: siteConfig.email,
          sameAs: [siteConfig.facebookUrl],
          hasMap: siteConfig.googleMapsUrl,
          address: {
            '@type': 'PostalAddress',
            streetAddress: siteConfig.streetAddress,
            addressLocality: siteConfig.city,
            addressRegion: siteConfig.state,
            postalCode: siteConfig.postalCode,
            addressCountry: 'US',
          },
        },
        {
          '@type': 'WebSite',
          '@id': `${siteConfig.siteUrl}/#website`,
          url: siteConfig.siteUrl,
          name: siteConfig.name,
          publisher: { '@id': `${siteConfig.siteUrl}/#business` },
        },
        {
          '@type': pathname === '/contact' ? 'ContactPage' : pathname === '/about' ? 'AboutPage' : 'WebPage',
          '@id': `${pageUrl}#webpage`,
          url: pageUrl,
          name: pageTitle,
          description: meta.description,
          isPartOf: {
            '@id': `${siteConfig.siteUrl}/#website`,
          },
          about: {
            '@id': `${siteConfig.siteUrl}/#business`,
          },
          primaryImageOfPage: {
            '@type': 'ImageObject',
            url: imageUrl,
          },
        },
      ],
    };

    if (!structuredDataTag) {
      structuredDataTag = document.createElement('script');
      structuredDataTag.type = 'application/ld+json';
      structuredDataTag.setAttribute('data-seo', 'local-business');
      document.head.appendChild(structuredDataTag);
    }

    structuredDataTag.textContent = JSON.stringify(structuredData);
  }, [location.pathname]);

  return null;
};

export default SeoManager;
