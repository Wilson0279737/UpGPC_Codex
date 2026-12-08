import { isManagedStaff, serializeCustomerOrder, verifyGuestOrderAccess } from '../../server/custom-build.mjs';
import { createCustomerAccountHandler } from '../../server/customer-account.mjs';
import { createStorefrontCustomerIdentity } from '../../server/netlify-customer-identity.mjs';
import { createOrdersStore } from './custom-build.mjs';

export const config = {
  path: '/api/customer-account',
  rateLimit: { windowLimit: 15, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};

export default async (request, context) => {
  try {
    const identity = createStorefrontCustomerIdentity(context);
    return await createCustomerAccountHandler({
      store: identity ? createOrdersStore(context) : null,
      identity,
      canClaimGuestOrder: (order, token, now) => verifyGuestOrderAccess(order, token, process.env.CUSTOM_BUILD_ACCESS_SECRET, now),
      serializeOrder: order => serializeCustomerOrder(order, process.env.CUSTOM_BUILD_PAYMENT_HOSTS),
      isStaff: customer => isManagedStaff(customer, process.env.CUSTOM_BUILD_STAFF_IDS),
    })(request);
  } catch (error) {
    console.error('Customer account service setup failed:', error?.name);
    return Response.json({ error: 'Account services are temporarily unavailable.' }, {
      status: 503, headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
    });
  }
};
