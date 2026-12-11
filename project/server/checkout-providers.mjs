import { createPayPalCheckoutProvider } from './paypal-checkout.mjs';
import { createStripeCheckoutProvider } from './stripe-checkout.mjs';

export function checkoutSettings(context, env = process.env) {
  const production = context?.deploy?.published === true && context.deploy.context === 'production';
  const config = { origin: null, providers: {}, test: !production };
  if (env.CUSTOM_BUILD_CHECKOUT_MODE !== (production ? 'live' : 'test')) return config;
  const rawOrigin = env.CUSTOM_BUILD_CHECKOUT_ORIGIN?.trim();
  if (!URL.canParse(rawOrigin)) return config;
  const origin = new URL(rawOrigin);
  if (origin.protocol !== 'https:' || origin.pathname !== '/' || origin.username || origin.password || origin.search || origin.hash || origin.port) return config;
  config.origin = origin.origin;

  const stripeKey = env.STRIPE_SECRET_KEY?.trim();
  const stripeSignatureSecret = env.STRIPE_CHECKOUT_WEBHOOK_SECRET?.trim();
  const stripePrefix = production ? /^[sr]k_live_/ : /^[sr]k_test_/;
  if (stripePrefix.test(stripeKey ?? '') && stripeSignatureSecret?.startsWith('whsec_')) {
    const stripe = createStripeCheckoutProvider({ secretKey: stripeKey, webhookSecret: stripeSignatureSecret });
    if (stripe) config.providers.stripe = stripe;
  }
  const paypalMerchantId = env.PAYPAL_MERCHANT_ID?.trim();
  const paypalWebhookId = env.PAYPAL_CHECKOUT_WEBHOOK_ID?.trim();
  if (env.PAYPAL_MODE === (production ? 'live' : 'sandbox') &&
    /^[A-Z0-9]{13}$/.test(paypalMerchantId ?? '') && /^[A-Za-z0-9]{1,50}$/.test(paypalWebhookId ?? '')) {
    const paypal = createPayPalCheckoutProvider({
      clientId: env.PAYPAL_CLIENT_ID?.trim(), clientSecret: env.PAYPAL_CLIENT_SECRET?.trim(),
      merchantId: paypalMerchantId, environment: env.PAYPAL_MODE,
      enableVenmo: env.PAYPAL_ENABLE_VENMO === 'true',
      webhookId: paypalWebhookId,
    });
    if (paypal) config.providers.paypal = paypal;
  }
  return config;
}
