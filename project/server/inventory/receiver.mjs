import { createPublicKey, verify } from 'node:crypto';
import { maxBytes, minute, publicInventory, validateSnapshot } from './snapshot.mjs';

const maxClockSkew = 5 * minute;
const blob = 'current';

function json(body, status = 200, extraHeaders = {}) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extraHeaders },
  });
}

function signingKey(value) {
  if (!value) return null;
  try {
    const encoded = value.trim();
    const format = { type: 'spki', format: 'der' };
    const key = createPublicKey({ ...format, key: Buffer.from(encoded, 'base64') });
    if (key.asymmetricKeyType === 'ed25519' && key.export(format).toString('base64') === encoded) return key;
  } catch {
    // Malformed keys must disable writes, including in previews.
  }
  return null;
}

async function readSnapshot(request, key, now) {
  const header = request.headers.get('x-inventory-signature');
  if (!header || !/^[A-Za-z0-9_-]{86}$/.test(header)) return json({ error: 'Invalid signature.' }, 401);
  const signature = Buffer.from(header, 'base64url');
  if (!request.body) return json({ error: 'Missing snapshot.' }, 400);
  if (Number(request.headers.get('content-length')) > maxBytes) return json({ error: 'Snapshot too large.' }, 413);

  // Verify the exact bytes before parsing, even if Content-Length was absent.
  const chunks = [];
  let size = 0;
  for await (const chunk of request.body) {
    size += chunk.byteLength;
    if (size > maxBytes) return json({ error: 'Snapshot too large.' }, 413);
    chunks.push(chunk);
  }
  const body = Buffer.concat(chunks);
  if (signature.toString('base64url') !== header || !verify(null, body, key, signature)) {
    return json({ error: 'Invalid signature.' }, 401);
  }

  try {
    const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body));
    const snapshot = validateSnapshot(input);
    if (snapshot.audience !== new URL(request.url).origin) return json({ error: 'Wrong destination.' }, 403);
    if (Math.abs(now() - Date.parse(snapshot.issuedAt)) > maxClockSkew) {
      return json({ error: 'Check the sync computer clock.' }, 400);
    }
    return snapshot;
  } catch {
    return json({ error: 'Invalid snapshot.' }, 400);
  }
}

export function createInventoryReceiver({ getDeployStore, getStore, env = process.env, now = Date.now }) {
  return async function inventory(request, context) {
    if (!['GET', 'POST'].includes(request.method)) {
      return json({ error: 'Unsupported method.' }, 405, { Allow: 'GET, POST' });
    }
    try {
      const deployment = context?.deploy?.context;
      if (!deployment) return json({ error: 'Inventory unavailable.' }, 503);
      const production = deployment === 'production';
      let snapshot;
      if (request.method === 'POST') {
        const key = signingKey(production ? env.INVENTORY_PUBLIC_KEY : env.INVENTORY_PREVIEW_PUBLIC_KEY);
        if (!key) return json({ error: 'Inventory updates are disabled.' }, 503);
        snapshot = await readSnapshot(request, key, now);
        if (snapshot instanceof Response) return snapshot;
      }

      // Production keeps its inventory across releases. Each preview gets an
      // isolated deploy store, even when a preview uses the same site ID.
      const openStore = production ? getStore : getDeployStore;
      const store = openStore({ name: 'inventory', consistency: 'strong' });
      const current = await store.getWithMetadata(blob, { type: 'json' });
      if (request.method === 'GET') {
        return json(publicInventory(current ? validateSnapshot(current.data) : null, now()));
      }

      // Never overwrite the snapshot if another writer won the race after our read.
      if (current) {
        const previous = Date.parse(current.data?.issuedAt);
        if (!current.etag || !Number.isFinite(previous)) return json({ error: 'Inventory unavailable.' }, 503);
        if (Date.parse(snapshot.issuedAt) <= previous) return json({ error: 'Snapshot already superseded.' }, 409);
      }
      const condition = current ? { onlyIfMatch: current.etag } : { onlyIfNew: true };
      const result = await store.setJSON(blob, snapshot, condition);
      if (!result.modified) return json({ error: 'Inventory changed during sync.' }, 409);
      return json({ accepted: true, issuedAt: snapshot.issuedAt });
    } catch {
      return json({ error: 'Inventory unavailable.' }, 503);
    }
  };
}
