// Run after npm run build with the same isolated browser dependencies as storefront-browser.mjs.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { storefrontServer } from '../scripts/preview.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const catalog = JSON.parse(await readFile('src/content/catalog.generated.json', 'utf8'));
const sold = JSON.parse(await readFile('src/content/sold.generated.json', 'utf8'));
const linked = catalog.find(pc => pc.status === 'available' && pc.marketplaceUrl?.includes('/marketplace/item/'));
const now = new Date('2026-08-16T17:00:00Z');
const at = seconds => new Date(now.getTime() + seconds * 1000).toISOString();
const ebay = {
  id: '101', title: 'Gaming tower', price: '$595.00', url: 'https://www.ebay.com/itm/101',
  image: 'https://i.ebayimg.com/images/test.jpg',
};
const facebook = {
  id: '202', title: 'Local monitor', price: '$115.00', url: 'https://www.facebook.com/marketplace/item/202/',
};
const fresh = { checkedAt: at(-60), expiresAt: at(3600) };
const empty = { managedFacebookIds: [], sources: [] };
let feed = empty;
const server = storefrontServer(() => feed);
const browser = await chromium.launch({ channel: process.env.QA_BROWSER_CHANNEL || undefined });
try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseURL = 'http://127.0.0.1:' + server.address().port;
  for (const width of [390, 1440]) {
    const context = await browser.newContext({ baseURL, viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    context.setDefaultTimeout(8000);
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === baseURL) return route.continue();
      if (url.href === ebay.image) return route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="100"><rect width="80" height="100"/></svg>',
      });
      return route.abort();
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.clock.install({ time: now });
    const visit = async path => {
      await Promise.all([page.waitForResponse('**/api/inventory'), page.goto(path)]);
    };
    feed = { managedFacebookIds: [facebook.id], sources: [
      { ...fresh, source: 'ebay', items: [
        ebay,
        { ...ebay, id: '102', title: 'Tower auction', url: 'https://www.ebay.com/itm/102', auction: true },
        { ...ebay, id: '103', title: 'Ended', url: 'https://www.ebay.com/itm/103', endsAt: at(-1) },
        { ...ebay, id: '104', title: 'Impersonator', url: 'https://www.ebay.com.example.test/itm/104' },
        { ...ebay, id: '105', title: 'Broken', url: 'javascript:alert(1)' },
        null,
      ] },
      { ...fresh, source: 'facebook', items: [facebook, { ...facebook, id: '203', url: 'http://www.facebook.com/marketplace/item/203/' }] },
      { ...fresh, source: 'catalog', items: [
        { id: '301', title: 'Desk mat', url: 'https://shop.example.test/mat', image: 'https://untrusted.test/mat.jpg' },
      ] },
    ] };
    await visit('/products');
    const extras = page.locator('#marketplace-listings');
    await extras.waitFor();
    assert.equal(await extras.getByRole('listitem').count(), 4);
    const ebaySection = page.getByRole('region', { name: 'eBay' });
    assert.equal(await ebaySection.locator('time').getAttribute('datetime'), fresh.checkedAt);
    const card = ebaySection.getByRole('link', { name: /Gaming tower/ });
    assert.equal(await card.getAttribute('href'), ebay.url);
    assert.equal(await card.getAttribute('rel'), 'noopener noreferrer');
    assert.ok((await card.textContent()).includes(ebay.price));
    await card.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.querySelector('#marketplace-listings img')?.naturalWidth === 80);
    assert.ok(!(await ebaySection.getByRole('link', { name: /Tower auction/ }).textContent()).includes(ebay.price));
    assert.equal(await page.getByRole('region', { name: 'Facebook Marketplace' }).getByRole('link').getAttribute('href'), facebook.url);
    const catalogSection = page.getByRole('region', { name: 'Meta business catalog' });
    assert.match(await catalogSection.getByRole('link').textContent(), /shop\.example\.test/);
    assert.equal(await catalogSection.locator('img').count(), 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const result = await new AxeBuilder({ page }).include('#marketplace-listings').analyze();
    assert.deepEqual(result.violations.map(v => v.id), []);

    // An auction and then its entire source expire without another API response.
    feed = { managedFacebookIds: [facebook.id], sources: [
      { ...fresh, source: 'ebay', items: [
        { ...ebay, auction: true, endsAt: at(30) },
        { id: '102', title: 'Workstation', url: 'https://www.ebay.com/itm/102' },
      ], expiresAt: at(60) },
      { ...fresh, source: 'facebook', items: [facebook] },
      { ...fresh, source: 'catalog', expiresAt: at(-1), items: [{ id: '303', title: 'Old', url: 'https://shop.example.test/old' }] },
    ] };
    await visit('/products');
    await extras.waitFor();
    assert.equal(await extras.locator('li').count(), 3);
    await page.clock.fastForward(35000);
    await card.waitFor({ state: 'detached' });
    assert.equal(await extras.locator('li').count(), 2);
    await page.clock.fastForward(30000);
    await ebaySection.waitFor({ state: 'detached' });
    assert.equal(await extras.locator('li').count(), 1);
    feed = { managedFacebookIds: [facebook.id], sources: [] };
    await page.clock.fastForward(60000);
    await extras.locator('li').waitFor({ state: 'detached' });
    await extras.getByRole('link', { name: 'Facebook Marketplace profile' }).waitFor();

    if (linked) {
      const id = linked.marketplaceUrl.match(/\/item\/(\d+)/)[1];
      feed = { managedFacebookIds: [id], sources: [
        { ...fresh, source: 'facebook', items: [{ id, title: 'Synced PC', price: '$1,123.45', url: linked.marketplaceUrl }] },
      ] };
      await visit('/products');
      const pc = page.locator('#pc-' + linked.id);
      await pc.getByText('$1,123.45', { exact: true }).waitFor();
      assert.equal(await extras.locator('li').count(), 0);
      assert.equal(await page.locator('#inventory .pc-card').count(), catalog.length);
      await pc.getByRole('button', { name: /Quick view/ }).click();
      await page.getByRole('dialog').getByText('$1,123.45', { exact: true }).waitFor();
      await page.getByRole('link', { name: 'Full details' }).click();
      await page.locator('.product-call-bar').getByText('$1,123.45', { exact: true }).waitFor();
      await page.waitForFunction(() => JSON.parse(document.querySelector('script[data-seo]').textContent)['@graph']
        .some(entry => entry.offers?.price === 1123.45));
      await visit('/products');
      await page.locator('.recent-pcs').getByText('$1,123.45', { exact: true }).waitFor();
      feed = { managedFacebookIds: [id], sources: [] };
      await page.clock.fastForward(121000);
      await pc.waitFor({ state: 'detached' });
      await page.locator('.recent-pcs').waitFor({ state: 'detached' });
      assert.equal(await page.locator('#inventory .pc-card').count(), catalog.length - 1);
      await visit('/products/' + linked.id);
      await page.getByRole('heading', { name: 'This PC isn’t currently listed.' }).waitFor();
      await page.waitForFunction(() => document.title.startsWith('PC listing unavailable')
        && !JSON.parse(document.querySelector('script[data-seo]').textContent)['@graph'].some(entry => entry.offers));
      assert.equal(await page.locator('.product-call-bar').count(), 0);
      await visit('/');
      await page.locator('.floor-item[href="/products/' + linked.id + '"]').waitFor({ state: 'detached' });
    }
    if (sold.length) {
      await visit('/products/' + sold[0].id);
      assert.equal(await page.locator('.product-page-status').textContent(), 'Sold');
    }
    await page.route('**/api/inventory', route => route.abort());
    await Promise.all([page.waitForEvent('requestfailed', request => request.url().endsWith('/api/inventory')), page.goto('/products')]);
    assert.equal(await extras.count(), 0);
    assert.equal(await page.locator('#inventory .pc-card').count(), catalog.length);
    assert.deepEqual(errors, []);
    await context.close();
    console.log('PASS', width, 'px · listings, source expiry, stock refresh, CMS detail, archive, fallback and accessibility');
  }
} finally {
  server.close();
  await browser.close();
}
