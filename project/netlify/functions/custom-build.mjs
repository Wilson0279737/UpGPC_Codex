import { getDeployStore, getStore } from '@netlify/blobs';
import { createHash } from 'node:crypto';
import { createBuildHandler, privateResponseHeaders } from '../../server/custom-build.mjs';
import { createStorefrontCustomerIdentity } from '../../server/netlify-customer-identity.mjs';
import { checkoutSettings } from '../../server/checkout-providers.mjs';

export const config = {
  path: '/api/custom-build',
  rateLimit: { windowLimit: 45, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};

const storeName = 'custom-build-orders-v1';
const orderKey = id => `orders/${id}`;
const photoKey = (id, photo) => `photos/${id}/${photo}`;
const accountPrefix = id => `account-orders/${createHash('sha256').update(id).digest('hex')}/`;

function createBlobStore(blobs) {
  async function readOrders(prefix, resolveKey) {
    const orders = [];
    for await (const { blobs: entries } of blobs.list({ prefix, paginate: true })) {
      for (let start = 0; start < entries.length; start += 16) {
        const batch = await Promise.all(entries.slice(start, start + 16).map(({ key }) => blobs.get(resolveKey(key), { type: 'json' })));
        orders.push(...batch.filter(Boolean));
      }
    }
    return orders;
  }

  return {
    async checkReadAccess() { await blobs.getMetadata('health/quote-intake'); },
    async getOrder(id) {
      const entry = await blobs.getWithMetadata(orderKey(id), { type: 'json' });
      if (!entry) return null;
      if (!entry.etag) throw new Error('Missing order version');
      return { order: entry.data, etag: entry.etag };
    },
    async putOrder(order, etag, { indexCustomer = false } = {}) {
      // Index before the conditional write. Any stale index entry is filtered against the authoritative order owner.
      if (order.customerAccountId && (etag === undefined || indexCustomer)) {
        await blobs.set(`${accountPrefix(order.customerAccountId)}${order.id}`, '', { onlyIfNew: true });
      }
      const condition = etag === undefined ? { onlyIfNew: true } : { onlyIfMatch: etag };
      return (await blobs.setJSON(orderKey(order.id), order, condition)).modified;
    },
    listOrders() { return readOrders('orders/', key => key); },
    async listCustomerOrders(customerId) {
      const prefix = accountPrefix(customerId);
      const orders = await readOrders(prefix, key => orderKey(key.slice(prefix.length)));
      return orders.filter(order => order.customerAccountId === customerId);
    },
    async putPhoto(id, photo, bytes) { await blobs.set(photoKey(id, photo), new Blob([bytes])); },
    async getPhoto(id, photo) { return blobs.get(photoKey(id, photo), { type: 'arrayBuffer' }); },
    async deletePhoto(id, photo) { await blobs.delete(photoKey(id, photo)); },
  };
}

export function createOrdersStore(context) {
  const live = context.deploy?.published === true && context.deploy.context === 'production';
  const options = { name: storeName, consistency: 'strong' };
  const blobs = live ? getStore(options) : getDeployStore(options);
  return createBlobStore(blobs);
}

export default async (request, context) => {
  let store;
  try {
    store = createOrdersStore(context);
  } catch (error) {
    console.error('Could not open custom build storage:', error?.name);
  }

  try {
    const checkout = checkoutSettings(context);
    const identity = createStorefrontCustomerIdentity(context);
    return await createBuildHandler({
      store,
      allowLocalAdmin: false,
      accessSecret: process.env.CUSTOM_BUILD_ACCESS_SECRET,
      paymentHosts: process.env.CUSTOM_BUILD_PAYMENT_HOSTS,
      shippingCountries: process.env.CUSTOM_BUILD_SHIPPING_COUNTRIES,
      staffIds: process.env.CUSTOM_BUILD_STAFF_IDS,
      managedCheckout: Boolean(checkout.origin && new URL(request.url).origin === checkout.origin && Object.keys(checkout.providers).length),
      getVerifiedCustomer: async request => identity ? await identity.getCustomer(request).catch(() => null) : null,
      checkIntakeAvailability: async () => {
        if (!identity) return false;
        const [signInAvailable] = await Promise.all([identity.supportsStorefrontSignIn(), store.checkReadAccess()]);
        return signInAvailable;
      },
    })(request);
  } catch (error) {
    console.error('Custom build service setup failed:', error?.name);
    return Response.json({ error: 'The order service is temporarily unavailable.' }, { status: 503, headers: privateResponseHeaders });
  }
};
