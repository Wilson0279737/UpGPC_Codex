import { gpuPricingSettings, updateGpuPrices } from '../../server/gpu-pricing.mjs';

export const config = { schedule: '@hourly' };

export default async function handler(_request, context) {
  const settings = gpuPricingSettings(context);
  if (!settings) return new Response(null, { status: 204 });
  try {
    await updateGpuPrices(settings);
  } catch {
    // Keep supplier credentials, responses, and wholesale costs out of function logs.
    throw new Error('Could not refresh the custom-build GPU price estimates.');
  }
  return new Response(null, { status: 204 });
}
