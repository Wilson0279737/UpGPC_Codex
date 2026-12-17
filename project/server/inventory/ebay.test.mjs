import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchEbay } from './ebay.mjs';

const credentials = { clientId: 'app', clientSecret: 'test-secret', refreshToken: 'secret+^#&=' };
const token = { access_token: 'test-access-token', expires_in: 7200, token_type: 'User Access Token' };
const timestamp = '2099-01-01T00:00:00.000Z';

function mock(...replies) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, ...options });
    const reply = replies.shift();
    if (reply instanceof Error) throw reply;
    if (reply instanceof Response) return reply;
    if (typeof reply === 'function') return new Response(reply(options.body));
    return typeof reply === 'string' ? new Response(reply) : Response.json(reply);
  };
  return { calls, fetchImpl };
}

function response(content, ack = 'Success') {
  return `<?xml version="1.0" encoding="UTF-8"?>
    <GetMyeBaySellingResponse xmlns="urn:ebay:apis:eBLBaseComponents">
      <Timestamp>${timestamp}</Timestamp><Ack>${ack}</Ack>${content}
    </GetMyeBaySellingResponse>`;
}

function page(items, total = items.length, pages = total ? 1 : 0) {
  return response(`<ActiveList><ItemArray>${items.join('')}</ItemArray><PaginationResult>
    <TotalNumberOfPages>${pages}</TotalNumberOfPages>
    <TotalNumberOfEntries>${total}</TotalNumberOfEntries>
    </PaginationResult></ActiveList>`);
}

function item(id, extra, type = 'FixedPriceItem') {
  return `<Item><ItemID>${id}</ItemID><ListingType>${type}</ListingType>
    <Title>PC &amp; monitor</Title>${extra}</Item>`;
}

const available = '<QuantityAvailable>1</QuantityAvailable>';

test('refreshes user access and reads every active page without exposing private seller fields', async () => {
  const one = item('99123456789012345', available + `
    <PrivateNotes>seller note</PrivateNotes><SKU>inventory code</SKU>
    <PictureDetails><GalleryURL>https://i.ebayimg.com/images/1.jpg</GalleryURL></PictureDetails>
    <SellingStatus><CurrentPrice currencyID="USD">1750</CurrentPrice></SellingStatus>`);
  const auction = item('2', `<Quantity>1</Quantity><TimeLeft>P1DT12M45S</TimeLeft>
    <SellingStatus><HighBidder><UserID>bidder</UserID></HighBidder>
    <CurrentPrice currencyID="USD">200.5</CurrentPrice></SellingStatus>`, 'Chinese');
  const { calls, fetchImpl } = mock(token, page([one, item('3', '<Quantity>0</Quantity>')], 3, 2), page([auction], 3, 2));
  assert.deepEqual(await fetchEbay(credentials, fetchImpl), [
    { id: '99123456789012345', title: 'PC & monitor', price: '$1,750.00',
      url: 'https://www.ebay.com/itm/99123456789012345', image: 'https://i.ebayimg.com/images/1.jpg' },
    { id: '2', title: 'PC & monitor', price: '$200.50', url: 'https://www.ebay.com/itm/2',
      auction: true, endsAt: '2099-01-02T00:12:45.000Z' },
  ]);
  assert.equal(calls.length, 3);
  for (const call of calls) {
    assert.equal(call.method, 'POST');
    assert.equal(call.redirect, 'error');
    assert.ok(call.signal instanceof AbortSignal);
  }
  const [auth, ...trading] = calls;
  assert.equal(auth.url, 'https://api.ebay.com/identity/v1/oauth2/token');
  assert.equal(auth.headers.Authorization, 'Basic ' + Buffer.from('app:test-secret').toString('base64'));
  assert.deepEqual(Object.fromEntries(new URLSearchParams(auth.body)), {
    grant_type: 'refresh_token', refresh_token: credentials.refreshToken,
  });
  for (const [i, call] of trading.entries()) {
    assert.equal(call.url, 'https://api.ebay.com/ws/api.dll');
    assert.equal(call.headers['X-EBAY-API-IAF-TOKEN'], token.access_token);
    assert.equal(call.headers['X-EBAY-API-CALL-NAME'], 'GetMyeBaySelling');
    assert.equal(call.headers['X-EBAY-API-SITEID'], '0');
    assert.ok(call.body.includes(`<PageNumber>${i + 1}</PageNumber>`));
    assert.ok(call.body.includes('<EntriesPerPage>200</EntriesPerPage>'));
    assert.doesNotMatch(call.body, /token|secret|RequesterCredentials|ReturnAll/i);
  }
});

test('excludes hidden, ended and sold listings including exhausted variants', async () => {
  const sold = '<Quantity>3</Quantity><SellingStatus><QuantitySold>3</QuantitySold></SellingStatus>';
  const variants = `<Variations><Variation>${sold}</Variation></Variations>`;
  const items = [
    '<Quantity>1</Quantity><QuantityAvailable>0</QuantityAvailable>',
    available + '<HideFromSearch>true</HideFromSearch>',
    available + '<ReasonHideFromSearch>OutOfStock</ReasonHideFromSearch>',
    available + '<TimeLeft>PT0S</TimeLeft>',
    sold, variants,
  ].map((fields, index) => item(index + 1, fields));
  items.push(item('7', available).replace('PC &amp; monitor', '7'));
  const { fetchImpl } = mock(token, page(items));
  assert.deepEqual(await fetchEbay(credentials, fetchImpl), []);
});

test('displays prices only for available variations and rejects non-eBay images', async () => {
  const entry = item(1, `<PictureDetails><GalleryURL>https://i.ebayimg.com.example.test/x</GalleryURL></PictureDetails>
    <Variations>
      <Variation><Quantity>0</Quantity><StartPrice currencyID="USD">5</StartPrice></Variation>
      <Variation><Quantity>1</Quantity><StartPrice currencyID="USD">15</StartPrice></Variation>
      <Variation><Quantity>3</Quantity><StartPrice currencyID="USD">20</StartPrice></Variation>
    </Variations>`);
  assert.deepEqual(await fetchEbay(credentials, mock(token, page([entry])).fetchImpl), [
    { id: '1', title: 'PC & monitor', url: 'https://www.ebay.com/itm/1', price: 'From $15.00' },
  ]);
});

test('requires a confirmed empty snapshot before clearing listings', async () => {
  const correlated = body => response(`<CorrelationID>${body.match(/<MessageID>([^<]+)/)[1]}</CorrelationID>`);
  for (const reply of [page([]), correlated]) {
    assert.deepEqual(await fetchEbay(credentials, mock(token, reply).fetchImpl), []);
  }
  for (const reply of [response(''), response('<ActiveList/>'), response('<CorrelationID>wrong</CorrelationID>')]) {
    await assert.rejects(fetchEbay(credentials, mock(token, reply).fetchImpl), /incomplete/);
  }
});

test('rejects truncated or duplicate pages, malformed items and inconsistent counts', async () => {
  const first = page([item(1, available)], 2, 2);
  for (const replies of [
    [first, first], [first, page([])], [first, response('')], [first, page([item(2, available)], 3, 2)],
    [page([item(1, available)], 2)], [page([item(1, available)], 25000, 125)],
    [page([item('abc', available)])], [page([item('1', '')])],
    [page([item('1', '<QuantityAvailable>1foo</QuantityAvailable>')])],
    [page([item('1', available + available)])], [page([item(1, available)]).slice(0, -5)],
    ['<!DOCTYPE data><data/>'], [response('', 'PartialFailure')], [response('', 'Warning')],
  ]) {
    await assert.rejects(fetchEbay(credentials, mock(token, ...replies).fetchImpl), /eBay/);
  }
});

test('does not leak secrets in transport, authentication, parser or provider errors', async () => {
  const secret = credentials.clientSecret;
  for (const [expected, ...replies] of [
    [/keys/, Response.json({ error: secret }, { status: 401 })],
    [/token/, secret], [/failed/, new Error(secret)], [/failed/, token, new Error(secret)],
    [/timed out/, token, new DOMException(secret, 'TimeoutError')],
    [/rate limit/, token, new Response(secret, { status: 429 })],
    [/failed/, token, Response.redirect('https://example.test/' + secret)],
    [/XML/, token, '<' + secret], [/code 931/, token, response(`<Errors>
      <ErrorCode>931</ErrorCode><ShortMessage>${secret}</ShortMessage></Errors>`, 'Failure')],
  ]) {
    await assert.rejects(fetchEbay(credentials, mock(...replies).fetchImpl), error => {
      assert.match(error.message, expected);
      assert.equal(error.stack.includes(secret), false);
      return true;
    });
  }
  const { calls, fetchImpl } = mock();
  await assert.rejects(fetchEbay({}, fetchImpl), /client ID/);
  assert.equal(calls.length, 0);
});
