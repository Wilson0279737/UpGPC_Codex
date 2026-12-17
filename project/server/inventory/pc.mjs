import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { storefrontServer } from '../../scripts/preview.mjs';
import { minute, maxBytes, publicInventory } from './snapshot.mjs';
import { feedPath, save, saveSettings, openData } from './windows.mjs';
import { destination, editFacebook, publicKey, publish, refresh, SetupError } from './sync.mjs';
import { ebayConsentUrl, exchangeEbayCode } from './ebay-auth.mjs';

const host = '127.0.0.1', port = 48731;
const origin = 'http://' + host + ':' + port;
const random = () => randomBytes(32).toString('base64url');
const asset = path => readFile(new URL(path, import.meta.url), 'utf8');
const ui = new Map(await Promise.all([
  ['/', 'dashboard.html', 'text/html'], ['/inventory.js', 'dashboard.js', 'text/javascript'],
  ['/inventory.css', 'dashboard.css', 'text/css'],
].map(async ([route, file, type]) => [route, { type, content: await asset(file) }])));
const pcs = JSON.parse(await asset('../../dist/admin/catalog.json')).filter(pc => pc.marketplaceUrl);
const data = await openData();
let code = random(), busy = false, pending, nextAt;
const sessions = new Map();

async function readFeed() {
  if ((await stat(feedPath)).size > maxBytes) throw new SetupError('Facebook feed too large.');
  return JSON.parse(await readFile(feedPath, 'utf8'));
}

function status() {
  const { settings, cache } = data;
  return {
    previewKey: publicKey(settings.preview), productionKey: publicKey(settings.production),
    target: settings.target, watch: settings.watch, ebay: !!settings.ebay, catalog: !!settings.catalog,
    feedPath, pcs, busy, nextAt, issues: cache.issues ?? {}, published: cache.published, attemptedAt: cache.attemptedAt,
    inventory: publicInventory(cache), lastFacebook: cache.sources.find(s => s.source === 'facebook')?.items ?? [],
  };
}

function required(value) {
  if (typeof value !== 'string' || !/^[!-~]{1,8192}$/.test(value)) throw new SetupError('Check the required fields.');
  return value;
}

async function update(command, input = {}) {
  if (busy) throw new SetupError('An update is running. Try again shortly.');
  busy = true;
  try {
    const settings = structuredClone(data.settings), cache = structuredClone(data.cache);
    let check = false;
    switch (command) {
      case 'authorize': {
        const state = random();
        const clientId = required(input.clientId), ruName = required(input.ruName);
        const url = ebayConsentUrl({ state, clientId, ruName });
        pending = { state, clientId, ruName, clientSecret: required(input.clientSecret), expires: Date.now() + 10 * minute };
        return { url };
      }
      case 'approval': {
        const consent = pending;
        pending = undefined;
        if (!consent || consent.expires < Date.now()) throw new SetupError('Restart eBay authorization.');
        const { clientId, clientSecret } = consent;
        let refreshToken;
        try { refreshToken = await exchangeEbayCode({ ...consent, callbackUrl: input.callbackUrl }); }
        catch { throw new SetupError('eBay could not verify the approval. Check the keys and restart authorization.'); }
        settings.ebay = { clientId, clientSecret, refreshToken };
        check = true;
        break;
      }
      case 'ebay':
        settings.ebay = { clientId: required(input.clientId), clientSecret: required(input.clientSecret), refreshToken: required(input.refreshToken) };
        check = true;
        break;
      case 'catalog':
        if (!/^\d{1,64}$/.test(input.catalogId)) throw new SetupError('Enter a numeric Meta catalog ID.');
        settings.catalog = { catalogId: required(input.catalogId), accessToken: required(input.accessToken) };
        check = true;
        break;
      case 'disconnect':
        if (!['ebay', 'catalog'].includes(input.source)) throw new SetupError('Invalid source.');
        delete settings[input.source];
        cache.sources = cache.sources.filter(s => s.source !== input.source);
        delete cache.issues?.[input.source];
        if (input.source === 'ebay') pending = undefined;
        break;
      case 'watch':
        settings.watch = input.watch === true;
        check = true;
        break;
      case 'facebook':
        if (settings.watch) throw new SetupError('Turn off automatic file import to make manual changes.');
        editFacebook(cache, input);
        break;
      case 'target':
        settings.target = destination(input.target);
        break;
      case 'sync':
        check = true;
        break;
      default: throw new SetupError('Unknown action.');
    }
    if (check) {
      await refresh(cache, settings, readFeed);
      nextAt = Date.now() + 30 * minute;
      if (['ebay', 'approval', 'catalog'].includes(command)) {
        const problem = cache.issues[command === 'catalog' ? 'catalog' : 'ebay'];
        if (problem) throw new SetupError(problem + ' No credentials were changed.');
      }
    }
    if (command !== 'sync' && command !== 'facebook') await saveSettings(settings);
    cache.issues ??= {};
    delete cache.issues.website;
    await save('inventory.json', JSON.stringify(cache));
    Object.assign(data, { cache, settings });
    if (settings.target && (cache.sources.length || cache.managedFacebookIds.length || cache.published)) {
      try { await publish(cache, settings); }
      catch (error) {
        cache.issues.website = error instanceof SetupError ? error.message : 'Could not verify website delivery. An automatic retry is scheduled.';
      }
      await save('inventory.json', JSON.stringify(cache));
    }
    return { saved: true };
  } finally {
    busy = false;
  }
}

const server = createServer(async (req, res) => {
  const reply = (status, value, type = 'application/json') => {
    res.writeHead(status, {
      'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; object-src 'none'",
    });
    res.end(type === 'application/json' ? JSON.stringify(value) : value);
  };
  if (req.headers.host !== host + ':' + port || (req.headers.origin && req.headers.origin !== origin)) return reply(403, {});
  if (req.method === 'GET' && ui.has(req.url)) {
    const file = ui.get(req.url);
    return reply(200, file.content, file.type);
  }
  if (req.method === 'GET' && req.url === '/health') return reply(200, { service: 'UpGPC Inventory', ready: true });
  if (req.method !== 'POST' || req.headers.origin !== origin || req.headers['content-type'] !== 'application/json') return reply(403, {});
  try {
    const chunks = [];
    let length = 0;
    for await (const chunk of req) {
      length += chunk.length;
      if (length > 32000) return reply(413, {});
      chunks.push(chunk);
    }
    const input = JSON.parse(Buffer.concat(chunks));
    if (req.url === '/login' && input.code === code) {
      code = random();
      await save('open.txt', origin + '/#' + code);
      const token = random();
      sessions.set(token, Date.now() + 8 * 60 * minute);
      return reply(200, { token });
    }
    const session = req.headers['x-session'];
    if (!(sessions.get(session) > Date.now())) return reply(401, { error: 'Reopen Inventory Sync from your desktop.' });
    if (req.url === '/status') return reply(200, status());
    if (req.url === '/logout') { sessions.delete(session); return reply(200, {}); }
    reply(200, await update(req.url.slice(1), input));
  } catch (error) {
    reply(400, { error: error instanceof SetupError ? error.message : 'Unable to save. Check the input and local storage.' });
  }
});
server.requestTimeout = 15000;
server.headersTimeout = 10000;

async function listen(instance, localPort) {
  await new Promise((resolve, reject) => instance.once('error', reject).listen(localPort, host, resolve));
}
await listen(server, port);
await listen(storefrontServer(() => publicInventory(data.cache)), port + 1);
await save('open.txt', origin + '/#' + code);
await save('pid.txt', String(process.pid));

async function tick() {
  for (const [session, end] of sessions) if (end <= Date.now()) sessions.delete(session);
  if (pending && pending.expires <= Date.now()) pending = undefined;
  if (busy || nextAt > Date.now()) return;
  try { await update('sync'); }
  catch {
    nextAt = Date.now() + 5 * minute;
    data.cache.issues = { service: 'Local sync failed. Check the inventory data folder.' };
  }
}
setInterval(tick, 15000);
await tick();
