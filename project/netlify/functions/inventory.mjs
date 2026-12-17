import { getDeployStore, getStore } from '@netlify/blobs';
import { createInventoryReceiver } from '../../server/inventory/receiver.mjs';
import keys from '../../server/inventory/public-keys.json' with { type: 'json' };

export const config = { path: '/api/inventory' };
// The checked-in values are verification keys only. A fork or a different
// domain must supply its own keys. A value of "disabled" revokes writes.
export default function inventory(request, context) {
  const origin = new URL(request.url).origin;
  const shop = origin === 'https://upgradegamingpcs.com';
  const preview = /^https:\/\/deploy-preview-\d+--website3-2\.netlify\.app$/.test(origin);
  const env = {
    INVENTORY_PUBLIC_KEY: process.env.INVENTORY_PUBLIC_KEY ?? (shop ? keys.production : undefined),
    INVENTORY_PREVIEW_PUBLIC_KEY: process.env.INVENTORY_PREVIEW_PUBLIC_KEY ?? (preview ? keys.preview : undefined),
  };
  return createInventoryReceiver({ getDeployStore, getStore, env })(request, context);
}
