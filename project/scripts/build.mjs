import { build } from 'vite';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { writeReviewHarness } from './write-review-harness.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = path.join(root, 'dist');
const server = path.join(root, '.prerender');
const preview = process.env.VITE_SITE_NOINDEX === 'true' || Boolean(process.env.CONTEXT && process.env.CONTEXT !== 'production');
process.env.VITE_SITE_NOINDEX = String(preview);
process.env.NODE_ENV = 'production';

// Both builds receive identical public configuration and prepared CMS content.
await build({ root, build: { outDir: dist, manifest: true } });
const clientManifest = JSON.parse(await readFile(path.join(dist, '.vite/manifest.json'), 'utf8'));
await build({ root, publicDir: false, build: { ssr: 'src/entry-server.tsx', outDir: server, emptyOutDir: true } });
const { renderPage, renderedPageEntries, publicPageEntries } = await import(pathToFileURL(path.join(server, 'entry-server.js')).href);
const template = await readFile(path.join(dist, 'index.html'), 'utf8');
if (!template.includes('<!--ssg-body-->') || !template.includes('<!--ssg-head-start-->')) throw new Error('Missing static rendering template markers.');
const escape = value => String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[character]);
const entries = renderedPageEntries();
if (new Set(entries.map(entry => entry.pathname)).size !== entries.length) throw new Error('Duplicate static page URL.');
const routes = [];
const lazyPageModules = {
  '/experience': 'src/pages/ExperiencePage.tsx',
  '/account': 'src/pages/AccountPage.tsx',
};
const collectStyles = (moduleId, seen = new Set()) => {
  if (seen.has(moduleId)) return [];
  seen.add(moduleId);
  const chunk = clientManifest[moduleId];
  if (!chunk) throw new Error(`Missing browser build manifest entry: ${moduleId}`);
  // Include static dependencies first to preserve the stylesheet cascade. Do not
  // traverse dynamic imports: unrelated page styles stay off the current route.
  return [...(chunk.imports || []).flatMap(dependency => collectStyles(dependency, seen)), ...(chunk.css || [])];
};

for (const { pathname } of [...entries, { pathname: '/404' }]) {
  const page = await renderPage(pathname, preview);
  if (!/<h1(?:\s|>)/.test(page.body)) throw new Error(`Page ${pathname} has no readable primary heading.`);
  if (pathname !== '/404' && page.status !== 200) throw new Error(`Missing route component for ${pathname}.`);
  const moduleId = lazyPageModules[pathname];
  const stylesheets = moduleId ? [...new Set(collectStyles(moduleId))]
    .filter(filename => !template.includes(`href="/${filename}"`)) : [];
  const routeStyles = stylesheets.map(filename => `<link rel="stylesheet" href="/${escape(filename)}" data-route-stylesheet />`).join('\n    ');
  const documentTemplate = pathname === '/' ? template : template.replace(/<!--brand-intro-start-->[\s\S]*?<!--brand-intro-end-->/, '');
  const html = documentTemplate
    .replace(/<!--ssg-head-start-->[\s\S]*?<!--ssg-head-end-->/, () => page.head)
    .replace('</head>', () => `${routeStyles ? `    ${routeStyles}\n  ` : ''}</head>`)
    .replace('<div id="root"><!--ssg-body--></div>', () => `<div id="root" data-prerendered="${escape(pathname)}">${page.body}</div>`);
  const filename = pathname === '/' ? 'index.html' : `${pathname.slice(1)}.html`;
  const target = path.join(dist, filename);
  if (!target.startsWith(`${dist}${path.sep}`)) throw new Error(`Invalid static path: ${pathname}`);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, html);
  routes.push({ pathname, filename, status: page.status, robots: page.robots });
}

const canonicalOrigin = 'https://upgradegamingpcs.com';
const urls = publicPageEntries().map(({ pathname, lastmod }) => `  <url><loc>${escape(canonicalOrigin + pathname)}</loc>${lastmod ? `<lastmod>${escape(lastmod)}</lastmod>` : ''}</url>`);
await writeFile(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);

// Keep known routes usable directly while unknown URLs get real 404 responses.
const redirects = await readFile(path.join(root, 'public/_redirects'), 'utf8');
// Netlify normalizes trailing slashes before matching rules. A rule such as
// /products/ -> /products would therefore redirect /products to itself.
// Slash aliases use the same document and its canonical; do not redirect them.
const canonicalRules = entries.filter(({ pathname }) => pathname !== '/').flatMap(({ pathname }) => [
  `${pathname}.html ${pathname} 301!`,
  `${pathname}/index.html ${pathname} 301!`,
]);
const pageRules = entries.filter(({ pathname }) => pathname !== '/').map(({ pathname }) => `${pathname} ${pathname}.html 200`);
await writeFile(path.join(dist, '_redirects'), `${redirects.trim()}\n/index.html / 301!\n${canonicalRules.join('\n')}\n${pageRules.join('\n')}\n/* /404.html 404\n`);
if (preview) {
  await writeFile(path.join(dist, '_headers'), `${await readFile(path.join(dist, '_headers'), 'utf8')}\n# Branch and deploy previews are review environments.\n/*\n  X-Robots-Tag: noindex, nofollow\n`);
  await writeReviewHarness(dist);
}
// Validation record stays outside the published output.
await writeFile(path.join(server, 'routes.json'), JSON.stringify(routes, null, 2));
await writeFile(path.join(server, 'client-manifest.json'), JSON.stringify(clientManifest, null, 2));
await rm(path.join(dist, '.vite'), { recursive: true, force: true });
await rm(path.join(server, 'entry-server.js'));
console.log(`Rendered ${entries.length} specific page documents and a 404. Sitemap: ${urls.length} public URLs. ${preview ? 'Preview indexing disabled.' : 'Production public pages indexable.'}`);
