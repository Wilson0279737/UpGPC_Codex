import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Static preview with real 404s; a development SPA fallback would hide defects.
const root = fileURLToPath(new URL('../dist/', import.meta.url));
const args = process.argv.slice(2);
const option = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] || fallback : fallback;
const port = Number(option('--port', process.env.PORT || '4173'));
const host = option('--host', '0.0.0.0');
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const exists = async name => { try { return (await stat(name)).isFile(); } catch { return false; } };
export function storefrontServer(getInventory = () => ({ sources: [], managedFacebookIds: [] })) {
return createServer(async (request, response) => {
  try {
    const url = new URL(request.url || '/', 'http://localhost');
    let pathname;
    try { pathname = decodeURIComponent(url.pathname); } catch { response.writeHead(400); response.end('Invalid URL'); return; }
    if (!['GET', 'HEAD'].includes(request.method || 'GET')) { response.writeHead(405, { Allow: 'GET, HEAD' }); response.end(); return; }
    if (pathname === '/api/inventory') {
      response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      response.end(request.method === 'HEAD' ? undefined : JSON.stringify(getInventory()));
      return;
    }
    const target = path.resolve(root, `.${pathname}`);
    if (!(target === path.resolve(root) || target.startsWith(path.resolve(root) + path.sep))) { response.writeHead(400); response.end('Invalid path'); return; }
    const redirect = destination => { response.writeHead(301, { Location: destination + url.search, 'X-Robots-Tag': 'noindex, nofollow' }); response.end(); };
    if (pathname === '/index.html') return redirect('/');
    if (pathname.endsWith('/index.html') && pathname !== '/admin/index.html' && await exists(path.join(root, `${pathname.slice(1, -11)}.html`))) return redirect(pathname.slice(0, -11));
    if (pathname.endsWith('.html') && !pathname.startsWith('/admin/') && pathname !== '/404.html' && await exists(target)) return redirect(pathname.slice(0, -5));
    let filename = pathname === '/' ? path.join(root, 'index.html') : target;
    let status = 200;
    if (!await exists(filename)) {
      if (await exists(`${target}.html`)) filename = `${target}.html`;
      else if (await exists(path.join(target, 'index.html'))) filename = path.join(target, 'index.html');
      else { filename = path.join(root, '404.html'); status = 404; }
    }
    response.writeHead(status, { 'Content-Type': mime[path.extname(filename)] || 'application/octet-stream', 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' });
    response.end(request.method === 'HEAD' ? undefined : await readFile(filename));
  } catch (error) { console.error(error); if (!response.headersSent) response.writeHead(500); response.end('Preview unavailable. Run npm run build first.'); }
});
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  storefrontServer().listen(port, host, () => console.log(`Static storefront preview at http://${host}:${port}`));
}
