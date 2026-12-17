import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, basename, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { setEnvironmentContext } from '@netlify/blobs';
import { BlobsServer } from '@netlify/blobs/server';
import inventory from '../../netlify/functions/inventory.mjs';
import { editFacebook, newSettings, publicKey, publish, website } from './sync.mjs';

test('Netlify handler creates and updates distinct local preview and production blobs', async () => {
  const settings = newSettings();
  process.env.INVENTORY_PUBLIC_KEY = publicKey(settings.production);
  process.env.INVENTORY_PREVIEW_PUBLIC_KEY = publicKey(settings.preview);
  const token = randomUUID();
  const parent = resolve(tmpdir());
  const directory = await mkdtemp(join(parent, 'upgpc-blobs-'));
  const server = new BlobsServer({ directory, token });
  try {
    const { address } = await server.start();
    assert.match(address, /^http:\/\/(localhost|127\.0\.0\.1):/);
    setEnvironmentContext({
      siteID: randomUUID(), deployID: 'abcdef1234', primaryRegion: 'us-east-1',
      edgeURL: address, uncachedEdgeURL: address, token,
    });
    for (const site of [website, 'https://deploy-preview-42--website3-2.netlify.app']) {
      const cache = { sources: [], managedFacebookIds: [] };
      const context = { deploy: { context: site === website ? 'production' : 'deploy-preview', published: site === website } };
      const read = async () => (await inventory(new Request(site + '/api/inventory'), context)).json();
      const send = () => publish(cache, { ...settings, target: site }, Date.now(),
        (url, options) => inventory(new Request(url, options), context));
      assert.deepEqual(await read(), cache);
      editFacebook(cache, { id: '123', price: 800, status: 'available', title: 'Fixture' });
      await send();
      assert.equal((await read()).sources[0].items[0].price, '$800.00');
      editFacebook(cache, { id: '123', status: 'sold' });
      await send();
      const updated = await read();
      assert.equal(updated.sources[0].items.length, 0);
      assert.deepEqual(updated.managedFacebookIds, ['123']);
    }
  } finally {
    await server.stop();
    if (dirname(directory) === parent && /^upgpc-blobs-\w{6}$/.test(basename(directory))) {
      await rm(directory, { recursive: true });
    }
  }
});
