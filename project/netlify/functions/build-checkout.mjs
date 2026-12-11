import { createCheckoutHandler } from '../../server/build-checkout.mjs';
import { checkoutSettings } from '../../server/checkout-providers.mjs';
import { privateResponseHeaders } from '../../server/custom-build.mjs';
import { getVerifiedCustomer } from '../../server/netlify-customer-identity.mjs';
import { createOrdersStore } from './custom-build.mjs';

export const config = {
  path: ['/api/build-checkout', '/api/build-checkout/webhooks/stripe', '/api/build-checkout/webhooks/paypal'],
};

export default async (request, context) => {
  try {
    return await createCheckoutHandler({
      ...checkoutSettings(context), store: createOrdersStore(context), accessSecret: process.env.CUSTOM_BUILD_ACCESS_SECRET,
      getCustomer: request => getVerifiedCustomer(request, context),
    })(request);
  } catch (error) {
    console.error('Build checkout setup failed:', error?.name);
    return Response.json({ error: 'Online checkout is temporarily unavailable.' }, { status: 503, headers: privateResponseHeaders });
  }
};
