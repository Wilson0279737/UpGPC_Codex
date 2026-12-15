import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { chromium, firefox, webkit } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';

// Exercise the built HTML and real 404s, not the Vite development fallback.
// CI installs the isolated Playwright and axe dependencies in verify.yml.
const port = process.env.QA_PORT || '4173';
const origin = 'http://127.0.0.1:' + port;
const output = process.env.QA_OUTPUT || 'qa-results';
const read = async name => JSON.parse(await readFile('src/content/' + name + '.json', 'utf8'));
const catalog = await read('catalog.generated');
const sold = await read('sold.generated');
const services = await read('services');
const { business, home } = await read('site');
const paths = [
  '/', '/products', '/services', '/about', '/contact', '/visit', '/policies', '/experience',
  ...services.pages.map(s => '/services/' + s.slug),
  ...catalog.map(p => '/products/' + p.id),
];
const samples = [
  '/', '/products', '/services', '/services/repairs', '/about', '/visit', '/contact', '/experience',
  ...(catalog[0] ? ['/products/' + catalog[0].id] : []),
];
const mobile = { width: 390, height: 844 };
const desktop = { width: 1440, height: 900 };
const results = [];
const failures = new Set();
const links = new Set();
const ids = new Map();
await mkdir(output, { recursive: true });
const server = spawn(process.execPath, ['scripts/preview.mjs', '--host', '127.0.0.1', '--port', port],
  { stdio: ['ignore','inherit','inherit'] });

async function check(name, test) {
  try {
    await test();
    results.push({ name, status: 'PASS' });
    console.log('PASS', name);
  } catch (e) {
    results.push({ name, status: 'FAIL', error: String(e) });
    console.error('FAIL', name, String(e));
  }
}
async function wait(predicate, label, ms = 8000) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (await predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 75));
  }
  throw new Error('Timed out: ' + label);
}
const button = (page, name) => page.getByRole('button', { name, exact: true });
const shot = (page, name, fullPage = false) => page.screenshot({
  path: output + '/' + name + '.png', fullPage, animations: 'disabled'
});
async function contextFor(browser, options = {}, monitor = true) {
  const ctx = await browser.newContext({ viewport: desktop, reducedMotion: 'no-preference', ...options });
  ctx.setDefaultTimeout(9000);
  // Never send test requests to real accounts, maps, social networks or email services.
  await ctx.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (url.href === business.mapEmbedUrl) return route.fulfill({ contentType: 'text/html', body: '<p>Map fixture</p>' });
    return route.abort();
  });
  if (monitor) {
    ctx.on('page', page => {
      page.on('pageerror', e => failures.add(page.url() + ' ' + e.message));
      page.on('console', message => {
        if (message.type() !== 'error') return;
        if (/404/.test(message.text()) && page.url().endsWith('/qa-no-such-page')) return;
        failures.add(page.url() + ' ' + message.text());
      });
    });
    ctx.on('response', response => {
      if (response.status() < 400 || response.url() === origin + '/qa-no-such-page') return;
      failures.add(response.status() + ' ' + response.url());
    });
    ctx.on('requestfailed', request => {
      if (!request.url().startsWith(origin + '/')) return;
      const error = request.failure()?.errorText || 'unknown error';
      // Browser navigation and responsive image source selection may cancel pending downloads.
      if (!/aborted|cancelled|canceled|NS_BINDING_ABORTED|WebKitErrorDomain:102/i.test(error)) failures.add(error + ' ' + request.url());
    });
  }
  await ctx.addInitScript(() => {
    window.__qaMetrics = { lcp: 0, cls: 0 };
    const observe = (type, callback) => {
      if (PerformanceObserver.supportedEntryTypes.includes(type)) {
        new PerformanceObserver(list => list.getEntries().forEach(callback)).observe({ type, buffered: true });
      }
    };
    observe('largest-contentful-paint', e => { window.__qaMetrics.lcp = e.startTime; });
    observe('layout-shift', e => { if (!e.hadRecentInput) window.__qaMetrics.cls += e.value; });
  });
  return ctx;
}
async function load(page, path, hydrate = true, expected = 200) {
  const response = await page.goto(new URL(path, origin).href, { waitUntil: 'domcontentloaded' });
  assert.equal(response.status(), expected);
  await page.locator('main h1').first().waitFor();
  if (!hydrate) return;
  // Wait for hydrated controls, including when system motion is already off.
  if (await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    await page.getByText('Motion reduced by device').waitFor();
  } else {
    await page.locator('[data-agency-motion="on"]').waitFor({ state: 'attached' });
  }
}
async function noOverflow(page) {
  await page.evaluate(() => document.fonts.ready);
  const size = await page.evaluate(() => ({
    viewport: innerWidth, html: document.documentElement.scrollWidth, body: document.body.scrollWidth,
  }));
  assert.ok(Math.max(size.html, size.body) <= size.viewport + 1, JSON.stringify(size));
}
async function decoded(locator) {
  await locator.scrollIntoViewIfNeeded();
  await wait(() => locator.evaluate(img => img.complete && img.naturalWidth > 0), 'image decoded');
}
async function countSelected(page, count) {
  await wait(async () => (await page.locator('#compare-pcs [role=status]').textContent()).includes(count + ' of 3 selected'),
    'comparison count ' + count);
}
async function loadedLinks(page, path) {
  const data = await page.evaluate(() => ({
    links: Array.from(document.links, link => link.href),
    ids: Array.from(document.querySelectorAll('[id]'), el => el.id),
    unsafe: Array.from(document.querySelectorAll('a[target="_blank"]'))
      .filter(link => !link.relList.contains('noopener') && !link.relList.contains('noreferrer')).map(link => link.href),
    missing: Array.from(document.images).filter(i => i.complete && !i.naturalWidth && i.currentSrc.startsWith(location.origin)).map(i => i.currentSrc),
  }));
  assert.deepEqual(data.unsafe, []);
  assert.deepEqual(data.missing, []);
  for (const href of data.links) if (new URL(href).origin === origin) links.add(href);
  ids.set(path, new Set(data.ids));
}
async function keyboardMenu(page) {
  const menu = button(page, 'Open navigation menu');
  const sheet = page.locator('#mobile-navigation');
  const bounds = await menu.boundingBox();
  assert.ok(bounds.width >= 44 && bounds.height >= 44);
  await menu.click();
  await sheet.waitFor();
  await page.keyboard.press('Tab');
  assert.ok(await sheet.evaluate(el => el.contains(document.activeElement)));
  await page.keyboard.press('Escape');
  await sheet.waitFor({ state: 'hidden' });
  assert.ok(await menu.evaluate(el => el === document.activeElement));
  await menu.click();
  await sheet.getByRole('link', { name: 'Shop PCs', exact: true }).click();
  await page.waitForURL('**/products');
  await noOverflow(page);
}
async function hero(page, touch = false) {
  await load(page, '/');
  assert.equal(await page.locator('#brand-intro,.machine-status,.route-brand-loading').count(), 0);
  assert.equal((await page.locator('#home-title').innerText()).replace(/\s+/g, ' ').trim().toLowerCase(), home.title.toLowerCase());
  assert.equal(await page.locator('.hero-shop').getAttribute('href'), '/products');
  assert.equal(await page.locator('.hero-service').getAttribute('href'), '/services');
  await page.locator('.rig-stage').waitFor();
  const explode = button(page, 'Explode PC');
  const assemble = button(page, 'Reassemble PC');
  if (touch) await explode.tap();
  else await explode.press('Enter');
  await assemble.waitFor();
  await noOverflow(page);
  if (touch) await assemble.tap();
  else await assemble.press('Space');
  await explode.waitFor();
}
async function timing(page, path, label) {
  await load(page, path);
  await page.waitForLoadState('load');
  await page.waitForTimeout(path === '/' ? 1600 : 600);
  const metrics = await page.evaluate(() => ({
    ...window.__qaMetrics, navigationMs: Math.round(performance.getEntriesByType('navigation')[0].duration),
  }));
  console.log(label, path, JSON.stringify(metrics));
}

let browser;
try {
  await wait(async () => { try { return (await fetch(origin)).ok; } catch { return false; } }, 'static server', 15000);
  browser = await chromium.launch({ headless: true });
  const ctx = await contextFor(browser);
  const page = await ctx.newPage();
  await check('Original logo animation runs once and yields to navigation', async () => {
    const p = await ctx.newPage();
    await p.addInitScript(() => {
      window.logoAnimations = [];
      document.addEventListener('animationstart', event => window.logoAnimations.push(event.animationName));
    });
    await load(p, '/');
    await p.waitForFunction(() => window.logoAnimations.includes('curtain'));
    await p.waitForFunction(() => !document.documentElement.hasAttribute('data-ignite'));
    for (const effect of ['rotor', 'expand-type', 'cartridge']) {
      assert.ok(await p.evaluate(name => window.logoAnimations.includes(name), effect));
    }
    await p.locator('.hero-shop').click();
    await p.waitForURL('**/products');
    await p.goBack();
    await p.locator('.hero-shop').waitFor();
    assert.equal(await p.locator('html[data-ignite]').count(), 0);
    await p.close();
  });
  for (const path of paths) await check('HTTP, heading and links ' + path, async () => {
    await load(page, path);
    assert.equal(await page.locator('main h1').count(), 1);
    await loadedLinks(page, path);
  });
  await check('Internal destinations and anchor targets', async () => {
    const unknown = new Set();
    for (const href of links) {
      const { pathname, hash } = new URL(href);
      if (!ids.has(pathname)) unknown.add(pathname);
      if (hash && ids.has(pathname)) assert.ok(ids.get(pathname).has(decodeURIComponent(hash.slice(1))), href);
    }
    for (const path of unknown) assert.equal((await fetch(origin + path, { method: 'HEAD', redirect: 'manual' })).status, 200, path);
    console.log('LOCAL LINKS', links.size);
  });
  await check('Missing route returns HTTP 404', () => load(page, '/qa-no-such-page', true, 404));
  for (const [width, height] of [[320,568],[375,667],[390,844],[430,932],[768,1024],[844,390],[1024,768],[1366,768],[1440,900],[1920,1080],[2560,1080]]) {
    await page.setViewportSize({ width, height });
    for (const path of samples) await check('Responsive ' + width + '×' + height + ' ' + path, async () => {
      await load(page, path);
      await noOverflow(page);
      if (path === '/' && width === 844) {
        const actions = await page.locator('.hero-actions').boundingBox();
        assert.ok(actions.y + actions.height <= height, 'shopping and service actions below landscape screen');
      }
      if (path === '/' && [320,390,768,1440,2560].includes(width)) await shot(page, 'home-' + width, true);
    });
  }

  await page.setViewportSize(desktop);
  await check('Keyboard exploded view, reload and immediate store access', async () => {
    await hero(page);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('.hero-shop').press('Enter');
    await page.waitForURL('**/products');
    await page.goBack();
    await page.locator('.hero-service').press('Enter');
    await page.waitForURL('**/services');
    assert.equal(await page.locator('#brand-intro').count(), 0);
  });
  await check('Natural scroll separates and restores the complete PC, keyboard discloses parts', async () => {
    await load(page, '/');
    await wait(() => page.locator('.rig-piece img').evaluateAll(images =>
      images.length === 9 && images.every(img => img.complete && img.naturalWidth)), 'component textures');
    await page.evaluate(() => scrollTo({ top: 155, behavior: 'instant' }));
    await page.locator('.rig-stage[data-separated=true]').waitFor();
    const roof = await page.locator('img[src="/rig/roof.webp"]').boundingBox();
    const nav = await page.locator('.masthead').boundingBox();
    assert.ok(roof.y >= nav.y + nav.height - 1, 'roof under header at full separation');
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await page.locator('.rig-plane[data-open=false]').waitFor();
    await button(page, 'Explode PC').press('Enter');
    await page.locator('.rig-stage[data-separated=true]').waitFor();
    await page.keyboard.press('Tab');
    const cooling = button(page, 'Liquid cooling');
    assert.ok(await cooling.evaluate(el => el === document.activeElement));
    await page.keyboard.press('Enter');
    await page.locator('.rig-note').waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await cooling.getAttribute('aria-expanded'), 'false');
    await page.keyboard.press('Escape');
    assert.ok(await button(page, 'Explode PC').evaluate(el => document.activeElement === el));
  });
  await check('A missing optional texture leaves the poster and shopping route usable', async () => {
    const isolated = await contextFor(browser, {}, false);
    try {
      await isolated.route('**/rig/gpu.webp', r => r.abort());
      const p = await isolated.newPage();
      await load(p, '/');
      await p.getByText('Illustrative build', { exact: true }).waitFor();
      await decoded(p.locator('.rig-poster img'));
      assert.ok(await p.locator('.rig-poster img').isVisible());
      assert.equal(await p.locator('.rig-piece').count(), 0);
      await p.locator('.hero-shop').click();
      await p.waitForURL('**/products');
    } finally { await isolated.close(); }
  });
  await check('Desktop category menu, focus return and filtered navigation', async () => {
    await load(page, '/');
    const menu = button(page, 'Shop PCs menu');
    await menu.press('ArrowDown');
    const gaming = page.locator('.mast-nav').getByRole('link', { name: 'Gaming PCs', exact: true });
    await wait(() => gaming.evaluate(el => document.activeElement === el), 'menu focus');
    await page.keyboard.press('Escape');
    assert.equal(await menu.getAttribute('aria-expanded'), 'false');
    assert.ok(await menu.evaluate(el => document.activeElement === el));
    await menu.click();
    await gaming.click();
    await page.waitForURL('**/products?type=gaming#inventory');
    if (catalog.length) await page.locator('.inventory-types button[aria-pressed=true]').filter({ hasText: /Gaming/i }).waitFor();
    await page.goBack();
    await page.locator('.hero-shop').waitFor();
  });

  await check('Direct guide visit retains readable HTML while its JavaScript loads', async () => {
    const isolated = await contextFor(browser, { viewport: mobile });
    let resume;
    const hold = new Promise(resolve => { resume = resolve; });
    try {
      const p = await isolated.newPage();
      await p.route(/\/assets\/ExperiencePage-[^/]+\.js$/, async route => {
        await hold;
        return route.continue();
      });
      const request = p.waitForRequest(/\/assets\/ExperiencePage-[^/]+\.js$/);
      await load(p, '/experience', false);
      await request;
      const title = await p.locator('main h1').elementHandle();
      assert.equal(await p.locator('.mast-toggle').getAttribute('href'), '#footer-navigation');
      assert.ok(await p.locator('main a[href="/products"]').count() > 0);
      assert.equal(await p.locator('.route-brand-loading').count(), 0);
      resume();
      await button(p, 'Explode PC').waitFor();
      assert.ok(await title.evaluate(el => el === document.querySelector('main h1')), 'lost guide HTML');
    } finally { resume(); await isolated.close(); }
  });

  // Delay and then fail only the guide chunk. Both cases start in a fresh cache.
  for (const fail of [false, true]) await check(fail ? 'Lazy route failure and recovery' : 'Loading only while route pending', async () => {
    const isolated = await contextFor(browser, { viewport: mobile }, !fail);
    try {
      const p = await isolated.newPage();
      await load(p, '/');
      await p.route(/\/assets\/ExperiencePage-[^/]+\.js$/, async route => {
        if (fail) return route.abort('failed');
        await new Promise(resolve => setTimeout(resolve, 1200));
        return route.continue();
      });
      // The guide is a legacy link. Exercise SPA navigation without promoting education in the store.
      const openGuide = () => p.evaluate(() => {
        history.pushState({ idx: 1 }, '', '/experience');
        dispatchEvent(new PopStateEvent('popstate'));
      });
      await openGuide();
      if (fail) {
        await p.getByRole('heading', { name: 'This page couldn’t open.' }).waitFor();
        await button(p, 'Reload page').waitFor();
        await p.locator('.route-load-error').getByRole('link', { name: 'Shop PCs' }).click();
        await p.waitForURL('**/products');
      } else {
        await p.locator('.route-brand-loading').waitFor({ state: 'visible', timeout: 3000 });
        await shot(p, 'guide-loading');
        await p.locator('#exploded-view').waitFor();
        await p.goBack();
        await openGuide();
        await p.locator('#exploded-view').waitFor();
      }
      assert.equal(await p.locator('#brand-intro,.route-brand-loading').count(), 0);
    } finally { await isolated.close(); }
  });

  await check('Throttled mobile CPU and network, scroll, direct shopping', async () => {
    const slow = await contextFor(browser, { viewport: mobile, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    try {
      const p = await slow.newPage();
      p.setDefaultTimeout(25000);
      const cdp = await slow.newCDPSession(p);
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false, latency: 120, downloadThroughput: 312500, uploadThroughput: 93750, connectionType: 'cellular4g',
      });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await timing(p, '/', 'THROTTLED LAB');
      await noOverflow(p);
      await shot(p, 'throttled-mobile');
      await p.evaluate(() => scrollTo(0, 170));
      await wait(() => p.evaluate(() => scrollY >= 169), 'native scroll');
      await p.locator('.hero-shop').tap();
      await p.waitForURL('**/products');
    } finally { await slow.close(); }
  });
  await page.setViewportSize(mobile);
  await check('Mobile drawer, keyboard dismissal and shop link', async () => {
    await load(page, '/');
    await keyboardMenu(page);
  });

  if (catalog.length) {
    await check('Search, category filter, split flap and card spotlight', async () => {
      await load(page, '/products');
      const image = page.locator('.pc-image-stage').first();
      await image.hover();
      await wait(() => image.evaluate(el => el.hasAttribute('data-spotlight') && !!el.style.getPropertyValue('--light-x')), 'card spotlight');
      await page.locator('.inventory-types button').nth(1).click();
      assert.equal(new URL(page.url()).searchParams.get('type'), 'gaming');
      await page.locator('.inventory-types button').first().click();
      const search = page.getByRole('searchbox', { name: 'Search current PCs' });
      await search.pressSequentially('4070super', { delay: 5 });
      assert.equal(await search.inputValue(), '4070super');
      assert.equal(new URL(page.url()).searchParams.get('q'), '4070super');
      await search.fill('qa-no-matching-pc-735');
      await page.locator('.stock-board .stock-leaves').first().waitFor({ state: 'attached' });
      await page.getByText('No PCs match these filters.').waitFor();
      await button(page, 'Show all current PCs').click();
      await search.fill(catalog[0].title.slice(0, 60));
      await page.locator('#pc-' + catalog[0].id).waitFor();
      await button(page, 'Clear PC search').click();
      assert.equal(await page.locator('.pc-card').count(), catalog.length);
    });

    await check('Estimated prices, live previews, sticky action and clearable history', async () => {
      await load(page, '/products');
      const priced = catalog.find(item => typeof item.price === 'number');
      if (priced) {
        const cost = await page.locator('#pc-' + priced.id + ' .pc-cost small').textContent();
        const total = (Math.round(priced.price * 106) / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
        assert.ok(cost.includes(total));
      }
      await page.locator('.discovery-quick-view').first().click();
      const dialog = page.getByRole('dialog');
      await dialog.waitFor();
      if (catalog.length > 1) {
        const name = await dialog.getByRole('heading').first().textContent();
        await button(dialog, 'Next').click();
        assert.notEqual(await dialog.getByRole('heading').first().textContent(), name);
      }
      await button(dialog, 'Close PC details').click();
      await page.locator('.recent-links a').first().click();
      const bar = page.locator('.product-call-bar');
      await bar.waitFor();
      assert.ok(await bar.evaluate(el => getComputedStyle(el).position === 'sticky' && el.getBoundingClientRect().bottom <= innerHeight + 1));
      await page.evaluate(() => window.scrollBy(0, 135));
      assert.ok(await bar.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight + 1));
      await page.goBack();
      await button(page, 'Clear history').click();
      await page.locator('.recent-pcs').waitFor({state: 'detached'});
      await page.reload();
      await page.locator('.inventory-toolbar').waitFor();
      assert.equal(await page.locator('.recent-pcs').count(), 0);
    });

    await check('Comparison and quick view survive filters, direct link and Back', async () => {
      await load(page, '/products');
      const count = Math.min(2, catalog.length);
      for (let i = 0; i < count; i++) await page.locator('.compare-toggle').nth(i).click();
      await countSelected(page, count);
      await noOverflow(page);
      const selected = page.url();
      assert.equal(new URL(selected).searchParams.getAll('compare').length, count);
      await shot(page, 'compare-mobile', true);
      await page.locator('.inventory-toolbar input[type=search]').fill('qa-never-a-real-product-5731');
      await page.getByText('No PCs match these filters.').waitFor();
      await countSelected(page, count);
      await button(page, 'Show all current PCs').click();
      await countSelected(page, count);
      await page.getByRole('button', { name: /Quick view:/ }).first().click();
      await page.getByRole('dialog').waitFor();
      await page.keyboard.press('Escape');
      await page.getByRole('dialog').waitFor({ state: 'hidden' });
      await page.locator('.pc-card').first().getByRole('link', { name: 'Explore this PC' }).click();
      await page.waitForURL('**/products/*');
      await page.goBack();
      await countSelected(page, count);
      await button(page, 'Clear comparison').click();
      await countSelected(page, 0);
      await load(page, '/products?budget=500');
      if (!await page.locator('#inventory-filters').isVisible()) await page.locator('.inventory-filter-toggle').click();
      assert.equal(await page.getByRole('combobox', { name: 'Budget' }).inputValue(), '500');
      assert.equal(await page.locator('.pc-card').count(), catalog.filter(p => typeof p.price === 'number' && p.price <= 500).length);
      await load(page, selected);
      await countSelected(page, count);
    });

    await check('Product contact, Marketplace handoff and optional dither inspection', async () => {
      const product = catalog[0];
      await load(page, '/products/' + product.id);
      const main = page.locator('main');
      const hrefs = await main.locator('a').evaluateAll(items => items.map(a => a.getAttribute('href')));
      assert.ok(hrefs.some(href => href.startsWith('tel:')));
      assert.ok(hrefs.some(href => href.startsWith('mailto:' + business.email)));
      if (product.marketplaceUrl) assert.ok(hrefs.includes(product.marketplaceUrl));
      if (product.image) {
        await button(page, 'Inspect photo detail').click();
        const detail = page.locator('.agency-inspect.is-inspecting');
        await detail.waitFor();
        assert.equal(await detail.locator('a').getAttribute('href'), product.image);
        if (product.image.startsWith('/')) await detail.locator('canvas').waitFor({ state: 'attached' });
        await button(page, 'Show whole photo').click();
        assert.equal(await detail.count(), 0);
      }
      await noOverflow(page);
    });

    await check('Account selection preview and clear without login or write', async () => {
      await load(page, '/account?save=' + encodeURIComponent(catalog[0].id));
      const title = page.locator('#selected-pc-title');
      assert.equal(await title.textContent(), catalog[0].title);
      assert.equal(await page.locator('main a[href="/admin/"]').count(), 0);
      await button(page, 'Clear selection').click();
      await title.waitFor({ state: 'detached' });
      assert.ok(!new URL(page.url()).searchParams.has('save'));
      await noOverflow(page);
    });
  }
  if (sold.length) await check('Archive search, pagination, reset and legacy modal link', async () => {
    await load(page, '/products');
    await page.locator('#sold-pcs summary').click();
    const search = page.getByRole('searchbox', { name: 'Search sold PCs' });
    await search.waitFor();
    await page.locator('.sold-card').first().waitFor();
    await search.pressSequentially('windowspc', { delay: 5 });
    assert.equal(await search.inputValue(), 'windowspc');
    await search.fill('qa-never-a-real-archive-product');
    await page.getByText('No sold PCs match these filters.').waitFor();
    await button(page, 'Show all sold PCs').click();
    await page.locator('.sold-card').first().waitFor();
    await noOverflow(page);
    if (sold.length > await page.locator('.sold-card').count()) {
      await button(page, 'Next').click();
      await page.getByText(/Page 2 of/).waitFor();
      await button(page, 'Previous').click();
      await page.getByText(/Page 1 of/).waitFor();
    }
    await shot(page, 'archive-mobile');
    await load(page, '/products?pc=' + encodeURIComponent(sold[0].id));
    await page.getByRole('dialog').waitFor();
    await button(page, 'Close PC details').click();
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
  });

  await check('Owner and practice workspace shells stay separate', async () => {
    for (const path of ['/admin/', '/admin/demo.html']) {
      const response = await page.goto(origin + path);
      assert.equal(response.status(), 200);
      assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex/);
      assert.equal(await page.locator('body').getAttribute('data-demo') === 'true', path.endsWith('demo.html'));
      await page.locator('#open-editor').waitFor();
    }
  });
  await check('Directions, email, telephone and opt-in map match the CMS', async () => {
    await load(page, '/contact');
    assert.equal(await page.locator('.contact-directions').getAttribute('href'), business.googleMapsUrl);
    assert.equal(await page.locator('.contact-methods a[href^="mailto:"]').getAttribute('href'), 'mailto:' + business.email);
    const tel = await page.locator('.contact-methods a[href^="tel:"]').getAttribute('href');
    assert.equal(tel.replace(/\D/g, '').slice(-10), business.phone.replace(/\D/g, '').slice(-10));
    const map = page.locator('main iframe');
    assert.equal(await map.count(), 0);
    await button(page, 'Show location map').click();
    await map.waitFor();
    assert.equal(await map.getAttribute('src'), business.mapEmbedUrl);
    await button(page, 'Hide location map').click();
    await map.waitFor({ state: 'detached' });
    await page.locator('main a[href="/visit"]').first().click();
    await page.waitForURL('**/visit');
    assert.equal(await page.locator('.visit-hours a').getAttribute('href'), business.googleMapsUrl);
    const form = page.locator('.shop-route');
    const route = () => form.evaluate(el => Object.fromEntries(new FormData(el)));
    assert.equal(await form.getAttribute('action'), 'https://www.google.com/maps/dir/');
    await button(page, 'Get directions').waitFor();
    const destination = business.streetAddress + ', ' + business.city + ', ' + business.state + ' ' + business.postalCode;
    assert.deepEqual(await route(), { api: '1', destination });
    await form.locator('summary').click();
    const address = form.getByRole('combobox');
    await address.fill('8048 mill');
    const first = form.getByRole('option').first();
    await first.waitFor();
    assert.match(await first.textContent(), /^8048 Miller Rd, MI 48473$/);
    await address.press('ArrowDown');
    await address.press('Enter');
    assert.equal((await route()).origin, '8048 Miller Rd, MI 48473');
    await address.fill('Lansing, MI');
    assert.equal((await route()).origin, 'Lansing, MI');
    await form.locator('summary').click();
    assert.deepEqual(await route(), { api: '1', destination });
  });
  await check('Smart service selection, inline errors, live preview and draft retention', async () => {
    await load(page, '/services?service=upgrades#repair-inquiry');
    assert.ok(await page.getByRole('radio', { name: 'Upgrade' }).isChecked());
    const details = page.locator('#repair-details');
    await details.focus();
    await details.blur();
    await page.locator('#repair-error').waitFor();
    assert.equal(await details.getAttribute('aria-invalid'), 'true');
    await details.fill('Add more storage');
    assert.equal(await details.getAttribute('aria-invalid'), 'false');
    await page.locator('.desk-preview summary').click();
    assert.match(await page.locator('.desk-preview pre').innerText(), /Add more storage/);
    await page.locator('.desk-picker label').first().click();
    assert.equal(await details.inputValue(), '');
    await page.locator('.desk-picker label').nth(1).click();
    assert.equal(await details.inputValue(), 'Add more storage');
  });
  await check('Service ripple starts and stops', async () => {
    await load(page, '/services');
    await decoded(page.locator('.service-art img'));
    await page.locator('.service-art').click();
    const canvas = page.locator('.service-art canvas');
    await canvas.waitFor();
    await canvas.waitFor({ state: 'hidden' });
  });
  await check('Repair inquiry from contact link safely encodes draft without sending', async () => {
    await load(page, '/contact');
    await page.locator('main a[href="/services/repairs#repair-inquiry"]').click();
    await page.locator('#repair-topic').selectOption({ label: 'No display' });
    await page.locator('#repair-model').fill('Test PC');
    const details = 'Screen black & #1? <test> + ✓';
    await page.locator('#repair-details').fill(details);
    const url = new URL(await page.getByRole('link', { name: /Open email draft/ }).getAttribute('href'));
    assert.equal(url.protocol, 'mailto:');
    assert.equal(url.pathname, business.email);
    assert.ok(url.searchParams.get('body').includes(details));
    await page.locator('#repair-inquiry summary').click();
    assert.ok((await page.locator('#repair-inquiry pre').textContent()).includes('Test PC'));
    await noOverflow(page);
  });
  await check('Renovation slider, particle portrait and persistent motion pause', async () => {
    await load(page, '/about');
    const slider = page.getByRole('slider');
    await slider.press('ArrowRight');
    assert.equal(await slider.inputValue(), '51');
    await slider.scrollIntoViewIfNeeded();
    const box = await slider.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * .8, box.y + box.height / 2, { steps: 8 });
    await page.mouse.up();
    assert.ok(Number(await slider.inputValue()) > 65);
    await button(page, 'Explore this photo in motion').click();
    await page.locator('#particle-portrait canvas').waitFor();
    await button(page, 'Replay portrait').waitFor();
    await button(page, 'Pause decorative motion').click();
    try {
      await page.locator('[data-agency-motion="off"]').waitFor();
      await page.reload({ waitUntil: 'domcontentloaded' });
      await button(page, 'Enable decorative motion').waitFor();
      assert.equal(await page.locator('#particle-portrait canvas').count(), 0);
      await button(page, 'Enable decorative motion').click();
      await page.locator('[data-agency-motion="on"]').waitFor();
    } finally { await page.evaluate(() => localStorage.removeItem('upgrade-showroom-motion')); }
  });
  await check('Upright storefront, showroom zoom and detail at both sizes', async () => {
    for (const width of [390,1440]) {
      await page.setViewportSize({ width, height: 900 });
      await load(page, '/visit');
      const photo = page.locator('#infinite-zoom img');
      await decoded(photo);
      assert.match(await photo.evaluate(i => i.currentSrc), /hero-storefront-dusk-/);
      assert.ok(await photo.evaluate(i => i.naturalHeight > i.naturalWidth));
      for (const name of ['Inside the showroom', 'A closer look at a build', 'At the storefront']) {
        const view = button(page, name);
        await view.click();
        assert.equal(await view.getAttribute('aria-pressed'), 'true');
        await decoded(photo);
      }
      await photo.screenshot({ path: output + '/visit-' + width + '.png', animations: 'disabled' });
      await noOverflow(page);
    }
  });
  await check('Buying guide parts and expandable answers', async () => {
    await load(page, '/experience');
    await page.locator('#exploded-view').waitFor();
    await page.locator('main details summary').first().click();
    await page.locator('main details[open] p').first().waitFor();
    await noOverflow(page);
  });
  for (const width of [390,1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [...samples, '/policies', '/account']) await check('Axe ' + width + ' ' + path, async () => {
      await load(page, path);
      await page.evaluate(() => document.fonts.ready);
      const report = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
      const violations = report.violations.map(v => ({ id: v.id, impact: v.impact, targets: v.nodes.map(n => n.target) }));
      const label = path === '/' ? 'home' : path.slice(1).replaceAll('/', '-');
      await writeFile(output + '/axe-' + width + '-' + label + '.json', JSON.stringify(report, null, 2));
      assert.deepEqual(violations, []);
    });
  }
  for (const path of ['/', '/products', '/experience']) await check('Local timing ' + path, () => timing(page, path, 'LOCAL LAB'));
  await ctx.close();

  const touch = await contextFor(browser, { viewport: mobile, hasTouch: true, isMobile: true });
  await check('Horizontal touch scrub and tap on a component', async () => {
    const p = await touch.newPage();
    await load(p, '/');
    await wait(() => p.locator('.rig-piece img').evaluateAll(images =>
      images.length === 9 && images.every(img => img.complete && img.naturalWidth)), 'mobile textures');
    const box = await p.locator('.rig-view').boundingBox();
    const input = await touch.newCDPSession(p);
    const swipe = (type, fraction) => input.send('Input.dispatchTouchEvent', {
      type, touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + box.width * fraction, y: box.y + box.height / 2 }]
    });
    await swipe('touchStart', .2);
    for (const x of [.25, .32, .4, .49, .59, .72]) await swipe('touchMove', x);
    await swipe('touchEnd');
    await p.locator('.rig-stage[data-separated=true]').waitFor();
    await button(p, 'Memory').tap();
    await p.locator('.rig-note').waitFor();
    await button(p, 'Reassemble PC').tap();
    await p.locator('.rig-plane[data-open=false]').waitFor();
    await p.close();
  });
  await check('Touch address autocomplete and manual fallback', async () => {
    const p = await touch.newPage();
    await load(p, '/visit');
    await p.locator('.shop-route summary').tap();
    const address = p.locator('#origin');
    await address.fill('8048 mill');
    await p.getByRole('option').first().tap();
    assert.equal(await address.inputValue(), '8048 Miller Rd, MI 48473');
    await noOverflow(p);
    await p.close();
  });
  await check('Touch exploded view and menu selection', async () => {
    const p = await touch.newPage();
    await hero(p, true);
    await button(p, 'Open navigation menu').tap();
    const sheet = p.locator('#mobile-navigation');
    await button(sheet, 'Shop PCs menu').tap();
    await sheet.getByRole('link', { name: 'Everyday PCs' }).tap();
    await p.waitForURL('**/products?type=everyday#inventory');
    await noOverflow(p);
  });
  await touch.close();

  const reduced = await contextFor(browser, { reducedMotion: 'reduce', viewport: { width: 320, height: 740 }, hasTouch: true, isMobile: true });
  await check('Device reduced motion and interactive alternatives', async () => {
    const p = await reduced.newPage();
    await load(p, '/');
    await p.locator('.rig-stage').waitFor();
    await p.evaluate(() => scrollTo(0, 180));
    assert.equal(await p.locator('html[data-ignite],[data-agency-motion=on]').count(), 0);
    assert.ok(await p.locator('.rig-stage').evaluate(el => el.getAnimations({ subtree: true }).length === 0));
    assert.equal(await p.locator('.rig-piece').count(), 0);
    await button(p, 'Explode PC').tap();
    await p.locator('.rig-stage[data-separated=true]').waitFor();
    await button(p, 'Graphics card').tap();
    await p.locator('.rig-note').waitFor();
    await load(p, '/about');
    assert.equal(await p.locator('#particle-portrait canvas').count(), 0);
    await p.getByRole('slider').press('ArrowLeft');
    assert.equal(await p.getByRole('slider').inputValue(), '49');
    await load(p, '/visit');
    await button(p, 'A closer look at a build').tap();
    await decoded(p.locator('#infinite-zoom img'));
    await load(p, '/services');
    assert.equal(await p.locator('.service-art canvas').count(), 0);
    await noOverflow(p);
  });
  await reduced.close();
  const nojs = await contextFor(browser, { javaScriptEnabled: false, viewport: mobile });
  const np = await nojs.newPage();
  for (const path of ['/', '/products', '/experience', '/services/repairs']) await check('Readable without JS ' + path, async () => {
    await load(np, path, false);
    assert.ok((await np.locator('main').innerText()).length > 100);
    assert.equal(await np.locator('#brand-intro').count(), 0);
    assert.equal(await np.locator('.mast-toggle').getAttribute('href'), '#footer-navigation');
    await np.locator('#footer-navigation a[href="/products"]').waitFor();
  });
  await nojs.close();
  for (const [name, engine] of [['Firefox', firefox], ['WebKit', webkit]]) {
    await check(name + ' mobile-width hero, navigation, comparison and guide', async () => {
      const b = await engine.launch({ headless: true });
      try {
        const cx = await contextFor(b, { viewport: mobile });
        const p = await cx.newPage();
        await hero(p);
        await keyboardMenu(p);
        if (catalog.length) {
          await p.locator('.compare-toggle').first().click();
          await countSelected(p, 1);
        }
        await load(p, '/experience');
        await p.locator('#exploded-view').waitFor();
        await noOverflow(p);
        await cx.close();
      } finally { await b.close(); }
    });
  }
  await check('No unhandled JS, hydration, console or local network errors', () => assert.deepEqual([...failures], []));
} finally {
  await browser?.close();
  server.kill();
  const failed = results.filter(r => r.status === 'FAIL').length;
  const summary = { passed: results.length - failed, failed };
  await writeFile(output + '/results.json', JSON.stringify({ ...summary, results }, null, 2));
  console.log('BROWSER SUMMARY', JSON.stringify(summary));
  if (failed) process.exitCode = 1;
}
