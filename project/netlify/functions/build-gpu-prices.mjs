import { gpuPricingSettings, readGpuPrices } from '../../server/gpu-pricing.mjs';

export const config = { path: '/api/build-gpu-prices' };

const headers = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex',
};

export default async function handler(request, context) {
  if (request.method !== 'GET') return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET' } });
  const settings = gpuPricingSettings(context);
  if (settings) {
    try { return Response.json(await readGpuPrices(settings), { headers }); }
    catch { return Response.json({ prices: {} }, { headers, status: 503 }); }
  }
  return Response.json({ prices: {} }, { headers });
}
