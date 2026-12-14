import { createServer } from 'node:http';
import path from 'node:path';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';
const ext = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.webm': 'video/webm',
};
// Optional comparison with an existing build of the previous storefront.
// Run in project with the same isolated Playwright install as test:browser.
const baseline = process.env.QA_BASELINE;
const runs = Number(process.env.QA_RUNS || 3);
if (!Number.isInteger(runs) || runs < 1 || runs % 2 === 0) throw Error('Use an odd, positive QA_RUNS');
const outdir = process.env.QA_OUTPUT || 'qa-results';
await mkdir(outdir, { recursive: true });
async function host(root) {
  const cached = new Map();
  const base = path.resolve(root);
  const server = createServer(async (req, res) => {
    try {
      const route = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      const filename = path.resolve(base, '.' + (route === '/' ? '/index.html' : route));
      if (!filename.startsWith(base + '/')) throw Error('outside origin');
      if (!cached.has(filename)) {
        const mime = ext[path.extname(filename)] || 'application/octet-stream';
        let data = await readFile(filename);
        const headers = { 'Content-Type': mime, 'Cache-Control': 'no-store' };
        if (/html|css|svg|javascript|json/.test(mime)) {
          data = gzipSync(data, { level: 6 });
          headers['Content-Encoding'] = 'gzip';
        }
        headers['Content-Length'] = data.length;
        cached.set(filename, [headers, data]);
      }
      const [headers, data] = cached.get(filename);
      res.writeHead(200, headers);
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { base: 'http://127.0.0.1:' + server.address().port, server };
}
const hosts = {};
if (baseline) hosts.before = await host(baseline);
hosts.after = await host('dist');
const b = await chromium.launch({ headless: true });
let data = [];
try {
  for (let i = 0; i < runs; i++)
    for (const label of i % 2 ? Object.keys(hosts).reverse() : Object.keys(hosts)) {
      const { base } = hosts[label];
      const ctx = await b.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        reducedMotion: 'no-preference',
        serviceWorkers: 'block',
      });
      await ctx.addInitScript(() => {
        window.metrics = { lcp: 0, cls: 0, interactions: [], lt: [], paints: [] };
        new PerformanceObserver((entries) => {
          for (const e of entries.getEntries()) {
            window.metrics.lcp = e.startTime;
            window.metrics.lcpOn = e.element?.className;
            window.metrics.lcpSize = e.size;
            window.metrics.lcpSrc = e.url?.split('/').at(-1);
          }
        }).observe({ type: 'largest-contentful-paint', buffered: true });
        new PerformanceObserver((entries) => {
          for (const e of entries.getEntries()) if (!e.hadRecentInput) window.metrics.cls += e.value;
        }).observe({ type: 'layout-shift', buffered: true });
        new PerformanceObserver((entries) => {
          for (const e of entries.getEntries())
            if (e.interactionId) window.metrics.interactions.push([e.interactionId, e.name, e.duration]);
        }).observe({ type: 'event', buffered: true, durationThreshold: 16 });
        new PerformanceObserver((entries) => {
          for (const e of entries.getEntries())
            window.metrics.lt.push([Math.round(e.startTime), Math.round(e.duration)]);
        }).observe({ type: 'longtask', buffered: true });
        new PerformanceObserver((entries) => {
          for (const e of entries.getEntries()) window.metrics.paints.push([e.name, e.startTime]);
        }).observe({ type: 'paint', buffered: true });
      });
      const p = await ctx.newPage();
      const cdp = await ctx.newCDPSession(p);
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
      p.on('response', (r) => {
        if (r.status() >= 400) errors.push([r.status(), r.url()]);
      });
      await cdp.send('Network.enable');
      await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 120,
        downloadThroughput: 312500,
        uploadThroughput: 93750,
        connectionType: 'cellular4g',
      });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await p.goto(base, { waitUntil: 'load', timeout: 45000 });
      await p.locator('[data-agency-motion=on]').waitFor({ timeout: 15000 });
      await p.waitForTimeout(2200);
      const result = await p.evaluate(() => {
        const nav = performance.getEntriesByType('navigation')[0];
        const resources = performance.getEntriesByType('resource');
        return {
          ...window.metrics,
          navMs: Math.round(nav.duration),
          html: nav.encodedBodySize,
          transfer: nav.transferSize + resources.reduce((s, r) => s + r.transferSize, 0),
          resources: resources.map((r) => [
            r.name.split('/').at(-1),
            r.encodedBodySize,
            Math.round(r.responseEnd),
          ]),
        };
      });
      await p.getByRole('button', { name: 'Open navigation', exact: true }).tap();
      await p.locator('#mobile-navigation').waitFor({ state: 'visible' });
      await p.waitForTimeout(450);
      result.interactions = await p.evaluate(() => window.metrics.interactions);
      result.maxTapMs = Math.max(0, ...result.interactions.map((e) => e[2]));
      const row = { label, i, errors, ...result };
      data.push(row);
      console.log(label, i + 1, { lcp: row.lcp, transfer: row.transfer, maxTapMs: row.maxTapMs, errors });
      if (errors.length || !row.lcp) process.exitCode = 1;
      await writeFile(outdir + '/bench.json', JSON.stringify(data, null, 2));
      await ctx.close();
    }
  const median = (a) => a.sort((a, b) => a - b)[Math.floor(a.length / 2)];
  for (const label of Object.keys(hosts)) {
    const rows = data.filter((d) => d.label === label);
    console.log(
      label,
      Object.fromEntries(
        ['lcp', 'cls', 'transfer', 'navMs', 'maxTapMs'].map((k) => [k, median(rows.map((r) => r[k]))]),
      ),
    );
  }
} finally {
  await b.close();
  for (const { server } of Object.values(hosts)) server.close();
}
