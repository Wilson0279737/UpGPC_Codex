export function isIpospaysLink(link?: string) {
  if (!link) return false;
  try { return new URL(link).origin === 'https://pay.ipospays.com'; }
  catch { return false; }
}
