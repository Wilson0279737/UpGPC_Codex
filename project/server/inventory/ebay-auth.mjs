const consentPage = 'https://auth.ebay.com/oauth2/authorize';
const tokenEndpoint = 'https://api.ebay.com/identity/v1/oauth2/token';
const invalidRedirect = 'Paste the complete HTTPS address from the eBay approval redirect.';

function validate(clientId, ruName, state) {
  if (![clientId, ruName].every(value => typeof value === 'string' && /^[a-zA-Z0-9_.~-]{1,256}$/.test(value))) {
    throw new Error('Enter the production eBay client ID and the eBay Redirect URL name (RuName).');
  }
  if (typeof state !== 'string' || !/^[a-zA-Z0-9_.~-]{16,256}$/.test(state)) {
    throw new Error('Missing or invalid eBay consent state. Start authorization again.');
  }
}

// The caller generates a fresh random state for each authorization attempt.
export function ebayConsentUrl({ clientId, ruName, state } = {}) {
  validate(clientId, ruName, state);
  const query = new URLSearchParams({
    client_id: clientId,
    redirect_uri: ruName,
    response_type: 'code',
    scope: 'https://api.ebay.com/oauth/api_scope',
    state,
  });
  return `${consentPage}?${query}`;
}

function approvalCode(callbackUrl, state) {
  const address = typeof callbackUrl === 'string' ? callbackUrl.trim() : '';
  if (address.length > 8192 || !/^https:\/\/[^/]/i.test(address) ||
      /[\s\\#]|%(?![a-f\d]{2})/i.test(address) || !URL.canParse(address)) throw new Error(invalidRedirect);
  // Only read the query. Never contact the pasted URL or forward it to eBay.
  const { username, password, searchParams } = new URL(address);
  if (username || password) throw new Error(invalidRedirect);
  if (searchParams.getAll('state').length !== 1 || searchParams.get('state') !== state) {
    throw new Error('The eBay redirect state does not match this authorization. Start again.');
  }
  if (searchParams.has('error')) throw new Error('eBay authorization was declined or failed. Start again.');
  const codes = searchParams.getAll('code');
  if (codes.length !== 1 || !/^[!-~]{1,1024}$/.test(codes[0])) throw new Error(invalidRedirect);
  return codes[0];
}

export async function exchangeEbayCode({ clientId, clientSecret, ruName, state, callbackUrl } = {}, fetchImpl = fetch) {
  validate(clientId, ruName, state);
  if (typeof clientSecret !== 'string' || !/^[!-~]+$/.test(clientSecret)) {
    throw new Error('Enter the eBay production client secret.');
  }
  // URL.searchParams decodes once. Form serialization encodes once for eBay.
  const code = approvalCode(callbackUrl, state);
  const signal = AbortSignal.timeout(20_000);
  let response;
  let data;
  try {
    response = await fetchImpl(tokenEndpoint, {
      method: 'POST',
      redirect: 'error',
      signal,
      headers: {
        Authorization: 'Basic ' + Buffer.from(`${clientId}:${clientSecret}`).toString('base64'),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: ruName }).toString(),
    });
    if (response.ok && !response.redirected) data = await response.json();
    else await response.body?.cancel();
  } catch (error) {
    // Transport errors and JSON parsing errors may contain credentials.
    if (signal.aborted || error?.name === 'TimeoutError') throw new Error('eBay authorization timed out. Start again.');
    throw new Error('Could not complete eBay authorization. Check the connection and start again.');
  }
  if ([400, 401, 403].includes(response.status)) {
    throw new Error('eBay rejected authorization. Check production keys and RuName, then request a fresh code.');
  }
  if (response.status === 429) throw new Error('eBay rate limit reached. Try authorizing later.');
  if (data?.error || typeof data?.refresh_token !== 'string' || !/^[!-~]+$/.test(data.refresh_token)) {
    throw new Error('eBay did not return a valid seller refresh token. Start authorization again.');
  }
  return data.refresh_token;
}
