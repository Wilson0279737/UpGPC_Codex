import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchCatalog } from './catalog.mjs';

const settings = { catalogId: '654321', accessToken: 'test-meta-secret' };
const product = {
  id: '99123456789012345',
  name: '  Desktop PC  ',
  url: 'https://shop.example.test/pc',
  image_url: 'https://cdn.example.test/pc.jpg',
  availability: 'in stock',
  visibility: 'published',
  inventory: 1,
  price: '$1,234.56',
  currency: 'USD',
};
const paging = { next: 'https://untrusted.test/?access_token=private', cursors: { after: 'a+&b=' } };
const firstPage = { data: [product], paging, summary: { total_count: 2 } };

function mock(...pages) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url: new URL(url), ...options });
    const page = pages.shift();
    if (page instanceof Error) throw page;
    return page instanceof Response ? page : Response.json(page);
  };
  return { calls, fetchImpl };
}

test('reads pages from the authorized Graph endpoint and returns only public fields', async () => {
  const summary = { total_count: 3 };
  const { calls, fetchImpl } = mock(
    { data: [product, { ...product, id: '2', availability: 'out of stock' }], paging, summary },
    { data: [{ ...product, id: '3', price: '24.95', image_url: 'http://unsafe.test' }], summary },
  );
  const listings = await fetchCatalog(settings, fetchImpl);
  assert.deepEqual(listings, [
    { id: product.id, title: 'Desktop PC', url: product.url, image: product.image_url, price: '$1,234.56' },
    { id: '3', title: 'Desktop PC', url: product.url, price: '$24.95' },
  ]);
  assert.equal(calls.length, 2);
  for (const { url, headers, redirect, signal } of calls) {
    assert.equal(url.origin, 'https://graph.facebook.com');
    assert.equal(url.pathname, '/v27.0/654321/products');
    assert.equal(url.searchParams.get('summary'), 'total_count');
    assert.equal(url.searchParams.has('access_token'), false);
    assert.equal(url.href.includes(settings.accessToken), false);
    assert.equal(headers.Authorization, `Bearer ${settings.accessToken}`);
    assert.equal(redirect, 'error');
    assert.ok(signal instanceof AbortSignal);
  }
  assert.equal(calls[0].url.searchParams.has('after'), false);
  assert.equal(calls[1].url.searchParams.get('after'), paging.cursors.after);
});

test('excludes unavailable and unpublished inventory, including an entirely sold catalog', async () => {
  const unavailable = [
    { availability: 'out of stock' }, { availability: 'mark_as_sold' }, { availability: 'preorder' },
    { availability: 'pending' }, { visibility: 'staging' }, { inventory: 0 }, { review_status: 'rejected' },
  ].map((patch, i) => ({ ...product, ...patch, id: String(i + 1) }));
  for (const data of [unavailable, []]) {
    const { fetchImpl } = mock({ data, summary: { total_count: data.length } });
    assert.deepEqual(await fetchCatalog(settings, fetchImpl), []);
  }
});

test('does not publish unsafe links or drop products silently when data is malformed', async () => {
  for (const patch of [
    { url: 'javascript:alert(1)' }, { url: 'http://shop.test' }, { url: 'https://user:pass@shop.test' },
    { url: 'https://shop.test/?access_token=private' }, { name: '  ' }, { id: 45 }, { visibility: null },
    { inventory: 'unknown' }, { availability: '' },
  ]) {
    const { fetchImpl } = mock({ data: [{ ...product, ...patch }], summary: { total_count: 1 } });
    await assert.rejects(fetchCatalog(settings, fetchImpl), /Meta/);
  }
  const { fetchImpl } = mock({
    data: [{ ...product, name: 'x'.repeat(300), price: '10000', image_url: 'data:,x' }],
    summary: { total_count: 1 },
  });
  assert.deepEqual(await fetchCatalog(settings, fetchImpl), [{ id: product.id, title: 'x'.repeat(256), url: product.url }]);
});

test('fails a whole refresh on incomplete pages, duplicate IDs, or a cursor loop', async () => {
  for (const pages of [
    [firstPage, { data: null }],
    [firstPage, { data: [product] }],
    [firstPage, { data: [], paging }],
    [{ ...firstPage, paging: { next: paging.next } }],
    [{ data: [] }],
    [{ data: [], summary: { total_count: 1 } }],
    [firstPage, { data: [], summary: { total_count: 1 } }],
  ]) {
    const { fetchImpl } = mock(...pages);
    await assert.rejects(fetchCatalog(settings, fetchImpl), /incomplete/);
  }
});

test('keeps provider messages, request details and credentials out of errors', async () => {
  const { accessToken: secret } = settings;
  for (const [failure, expected] of [
    [new Error(secret), /request failed/],
    [new DOMException(secret, 'TimeoutError'), /timed out/],
    [new Response(secret, { status: 500 }), /request failed/],
    [Response.json({ error: { message: secret, code: 190 } }, { status: 400 }), /permissions/],
    [Response.json({ error: { message: secret } }, { status: 429 }), /rate limit/],
    [{ error: { message: secret }, data: [] }, /rejected/],
  ]) {
    const { fetchImpl } = mock(firstPage, failure);
    await assert.rejects(fetchCatalog(settings, fetchImpl), error => {
      assert.match(error.message, expected);
      assert.equal(error.stack.includes(secret), false);
      assert.equal(error.cause, undefined);
      return true;
    });
  }
});

test('rejects invalid configuration before making requests', async () => {
  const { calls, fetchImpl } = mock();
  for (const config of [{ catalogId: '../me' }, { accessToken: 'bad\r\nheader' }, { accessToken: '' }]) {
    await assert.rejects(fetchCatalog({ ...settings, ...config }, fetchImpl), /catalog ID/);
  }
  assert.equal(calls.length, 0);
});
