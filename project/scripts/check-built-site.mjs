import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = filename => readFile(path.join(root, filename), 'utf8');
const site = JSON.parse(await read('src/content/site.json'));
const services = JSON.parse(await read('src/content/services.json'));
const inventory = JSON.parse(await read('src/content/catalog.generated.json'));
const sold = JSON.parse(await read('src/content/sold.generated.json'));
const routes = JSON.parse(await read('.prerender/routes.json'));
const origin = 'https://upgradegamingpcs.com';
const xml = await read('dist/sitemap.xml');
assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
assert.match(xml, /<\/urlset>\s*$/);
assert.doesNotMatch(xml, /<html|<div|<script/i);
const sitemapUrls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
const expectedUrls = [
  ...['/', '/products', '/services', '/about', '/contact', '/visit', '/policies', '/experience'],
  ...services.pages.map(service => `/services/${service.slug}`),
  ...inventory.map(product => `/products/${product.id}`),
].map(route => origin + route);
assert.deepEqual([...sitemapUrls].sort(), [...expectedUrls].sort(), 'Sitemap must contain exactly the current canonical public pages.');
assert.equal(new Set(sitemapUrls).size, sitemapUrls.length, 'No duplicate sitemap URLs.');
assert.ok(!sitemapUrls.some(url => /\/account|\/admin/.test(url)), 'Private routes are excluded.');

const decode = text => text.replace(/<!--[^]*?-->/g, '').replace(/&(?:amp|lt|gt|quot|#39|#x27);/g, entity => ({ '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&#x27;': "'" })[entity]);
const pages = new Map();
for (const route of routes) {
  const html = await read(`dist/${route.filename}`);
  const body = html.match(/<body>([\s\S]*)<\/body>/)?.[1] || '';
  assert.match(body, /<h1(?:\s|>)/, `${route.pathname}: readable heading in initial HTML`);
  assert.match(html, /<meta name="description" content="[^"]+"/);
  assert.match(html, new RegExp(`<meta name="robots" content="${route.robots}"`));
  assert.ok(!html.includes('<!--ssg-body-->'), `${route.pathname}: rendering placeholder was replaced`);
  const jsonTags = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
  const graph = jsonTags.flatMap(match => JSON.parse(match[1])['@graph'] || []);
  const publicDocument = !['/account', '/404'].includes(route.pathname);
  assert.equal(jsonTags.length, publicDocument ? 1 : 0, `${route.pathname}: structured data count`);
  if (publicDocument) {
    assert.ok(html.includes(`<link rel="canonical" href="${origin}${route.pathname}"`), `${route.pathname}: correct canonical`);
    const business = graph.find(node => node['@type'] === 'ElectronicsStore');
    assert.ok(business, `${route.pathname}: valid store type`);
    assert.equal(business.name, site.business.name);
    assert.equal(business.address.streetAddress, site.business.streetAddress);
    assert.equal(business.telephone.replace(/\D/g, '').slice(-10), site.business.phone.replace(/\D/g, '').slice(-10));
    assert.ok(decode(body).includes(site.business.streetAddress), `${route.pathname}: business address is visible`);
    assert.equal(business.openingHoursSpecification.length, site.business.openingHours.length);
  } else {
    assert.doesNotMatch(html, /<link rel="canonical"/);
    assert.match(route.robots, /noindex/);
  }
  assert.ok(!graph.some(node => node['@type'] === 'ComputerStore'), 'Use a defined Schema.org business type.');
  pages.set(route.pathname, { html, body: decode(body), graph, route });
}

for (const product of [...inventory, ...sold]) {
  const pathname = `/products/${product.id}`;
  const page = pages.get(pathname);
  assert.ok(page, `${pathname}: product has its own document`);
  assert.ok(page.body.includes(product.title), `${pathname}: product title is delivered in body HTML`);
  for (const field of ['cpu', 'gpu', 'ram', 'storage']) if (product[field]) assert.ok(page.body.includes(product[field]), `${pathname}: ${field} is visible`);
  if (product.warrantyNote) assert.ok(page.body.includes(product.warrantyNote), `${pathname}: verified product warranty note is visible in initial HTML`);
  const schema = page.graph.find(node => node['@type'] === 'Product');
  assert.ok(schema, `${pathname}: Product data is present`);
  assert.equal(schema.name, product.title);
  assert.equal(schema.description, product.description);
  assert.equal(schema.url, origin + pathname);
  if (!product.condition) assert.ok(!schema.itemCondition && !schema.offers?.itemCondition, `${pathname}: unknown condition is not invented`);
  else {
    const expected = `https://schema.org/${{ new: 'NewCondition', used: 'UsedCondition', refurbished: 'RefurbishedCondition' }[product.condition]}`;
    assert.equal(schema.itemCondition, expected);
  }
  if (!product.brand) assert.ok(!schema.brand, `${pathname}: unknown brand is not invented`);
  if (product.status === 'sold') {
    assert.ok(!schema.offers, `${pathname}: sold PC has no current Offer`);
    assert.match(page.route.robots, /noindex/);
    assert.ok(!sitemapUrls.includes(origin + pathname));
  } else {
    assert.ok(pages.get('/products').body.includes(`href="${pathname}"`), `${pathname}: crawlable link from inventory`);
    if (typeof product.price === 'number') {
      assert.equal(schema.offers.price, product.price);
      assert.equal(schema.offers.priceCurrency, 'USD');
      assert.equal(schema.offers.availability, `https://schema.org/${product.status === 'available' ? 'InStock' : 'OutOfStock'}`);
      const price = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: Number.isInteger(product.price) ? 0 : 2 }).format(product.price);
      assert.ok(page.body.includes(price), `${pathname}: schema price matches visible price`);
    } else assert.ok(!schema.offers, `${pathname}: unknown price has no invented offer`);
    const urlEntry = xml.match(new RegExp(`<url><loc>${origin}${pathname}</loc>(.*?)</url>`))?.[1];
    assert.equal(urlEntry || '', product.updatedAt ? `<lastmod>${product.updatedAt}</lastmod>` : '', `${pathname}: modification date only from explicit content date`);
  }
}
for (const service of services.pages) {
  const pathname = `/services/${service.slug}`;
  const page = pages.get(pathname);
  assert.ok(page.body.includes(service.title));
  assert.ok(page.body.includes(service.description));
  assert.equal(page.graph.find(node => node['@type'] === 'Service')?.description, service.description);
}
// Lazy route styles must be delivered alongside prebuilt markup even when JS is
// disabled; checking only the rendered body would miss an unstyled first load.
const clientManifest = JSON.parse(await read('.prerender/client-manifest.json'));
const experienceStyles = clientManifest['src/pages/ExperiencePage.tsx']?.css || [];
assert.ok(experienceStyles.length, 'The browser manifest identifies the interactive showroom stylesheet.');
const experienceHead = pages.get('/experience').html.match(/<head>([\s\S]*?)<\/head>/)?.[1] || '';
const homeHead = pages.get('/').html.match(/<head>([\s\S]*?)<\/head>/)?.[1] || '';
for (const stylesheet of experienceStyles) {
  assert.ok(experienceHead.includes(`<link rel="stylesheet" href="/${stylesheet}"`), `${stylesheet}: linked in initial experience HTML`);
  assert.ok((await read(`dist/${stylesheet}`)).trim().length, `${stylesheet}: referenced CSS file exists and contains styles`);
  assert.ok(!homeHead.includes(`href="/${stylesheet}"`), `${stylesheet}: unrelated home page stays lightweight`);
}
const robots = await read('dist/robots.txt');
assert.doesNotMatch(robots, /<html|<script/i);
assert.match(robots, /User-agent: OAI-SearchBot\s+Allow: \/\s+Disallow: \/account\s+Disallow: \/admin/);
assert.match(robots, /Sitemap: https:\/\/upgradegamingpcs\.com\/sitemap\.xml/);
const redirects = await read('dist/_redirects');
assert.doesNotMatch(redirects, /\/\*\s+\/index\.html\s+200/);
assert.match(redirects, /\/\* \/404\.html 404/);
assert.match(redirects, /\/account \/account\.html 200/);
assert.match(redirects, /https:\/\/upgradegamingpcs\.com\/admin https:\/\/upgrade-gaming-pcs-staging\.netlify\.app\/admin\/ 302!/);
// The CDN ignores a trailing slash when matching redirect sources. Reject a
// self-redirect under that real hosting behavior before publishing a build.
const normalizedRedirectUrl = value => {
  const url = new URL(value, origin);
  return url.origin + (url.pathname.replace(/\/+$/, '') || '/') + url.search;
};
for (const line of redirects.split('\n').filter(line => line.trim() && !line.trim().startsWith('#'))) {
  const [from, to, status] = line.trim().split(/\s+/);
  if (/^30[12378]!?$/.test(status || '301')) assert.notEqual(normalizedRedirectUrl(from), normalizedRedirectUrl(to), `Netlify-normalized redirect must not loop: ${line}`);
}
assert.match(await read('../netlify.toml'), /\[build\.processing\.html\]\s*\n\s*pretty_urls\s*=\s*false/, 'The host must preserve the generated canonical links and hydrated HTML.');
const reviewHarness = await read('dist/__review/mobile.html').catch(error => {
  if (error.code === 'ENOENT') return null;
  throw error;
});
if (pages.get('/').route.robots.includes('noindex')) {
  assert.match(reviewHarness || '', /<meta name="robots" content="noindex,\s*nofollow"/);
} else {
  assert.equal(reviewHarness, null, 'Responsive review fixtures must never be published in production.');
}
assert.ok(!sitemapUrls.some(url => url.includes('/__review/')), 'Review fixtures are excluded from discovery.');
console.log(`Static HTML verified: ${routes.length} documents, ${inventory.length} current products, ${sold.length} sold archives, ${services.pages.length} services, ${sitemapUrls.length} sitemap URLs. CMS values, Product/Offer/Service data, canonicals, private exclusions and 404 routing match.`);

assert.match(pages.get('/').body, /id="welcome-graphics-card"/);
assert.match(pages.get('/').body, /class="upgrade-signature"/);
assert.doesNotMatch(pages.get('/').body, /Buying your first gaming PC/);
assert.doesNotMatch(pages.get('/products').body, /id="buyer-guide-title"/);
assert.match(pages.get('/experience').body,/id="exploded-view"/);
assert.match(pages.get('/about').body,/id="before-after"/);
assert.match(pages.get('/about').body,/id="particle-portrait"/);
assert.match(pages.get('/visit').body,/id="infinite-zoom"/);
assert.match(pages.get('/services/repairs').body,/id="repair-inquiry"/);
if(inventory.length) {
  assert.match(pages.get('/products').body,/id="compare-pcs"/);
  assert.match(pages.get('/products').body,/class="compare-toggle"/);
}
assert.match(pages.get('/').body,/data-agency-motion="off"/,'Static HTML starts in a nonanimated state.');
assert.doesNotMatch(pages.get('/').body,/>Explore<\/a>/,'No centralized effects menu.');
console.log('Contextual effects, buyer guide, inquiry and comparison HTML verified.');

assert.match(pages.get('/visit').body,/hero-storefront-dusk-/,'The visit photo uses an upright responsive asset.');

assert.doesNotMatch(pages.get("/").body, /id="brand-intro"|Enter the Machine/);
assert.match(pages.get("/").body, /class="rig-stage"/);
assert.match(pages.get("/").body, /src="\/rig\/assembled.webp"/);
assert.doesNotMatch(pages.get('/').body,/data-machine-(?:active|progress|scene)|class="machine-status/,'No scroll timeline or stage labels.');
assert.doesNotMatch(pages.get('/products').body,/id="brand-intro"/,'Product browsing has no startup overlay.');
assert.doesNotMatch(pages.get('/account').body,/id="brand-intro"/,'Account callbacks have no startup overlay.');
assert.match(pages.get('/').body,/id="home-showroom"/,'The showroom is available as static content.');
assert.match(pages.get('/').body,/id="on-the-floor"/,'The inventory handoff is crawlable.');
assert.doesNotMatch(pages.get('/products').body,/class="home-machine-grid"/,'Machine scene is homepage-only.');
