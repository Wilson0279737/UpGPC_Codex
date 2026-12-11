const sessionCookie = 'nf_jwt=';
const accessTokenPattern = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

export class CustomerIdentityError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const normalizeCustomerEmail = email => typeof email === 'string' ? email.trim().toLowerCase() : '';

function validCustomerEmail(email) {
  return email.length <= 254 && /^[^\s\x00-\x1f\x7f@]+@[^\s\x00-\x1f\x7f@.]+(?:\.[^\s\x00-\x1f\x7f@.]+)+$/.test(email);
}

function validAccessToken(token) {
  return typeof token === 'string' && token.length <= 3500 && accessTokenPattern.test(token);
}

function readSessionCookie(request) {
  const entry = request.headers.get('cookie')?.split(';')
    .map(part => part.trim()).find(part => part.startsWith(sessionCookie));
  if (!entry) return '';
  try {
    const token = decodeURIComponent(entry.slice(sessionCookie.length));
    return validAccessToken(token) ? token : '';
  } catch {
    return '';
  }
}

function providerUrl(input) {
  if (!input?.trim()) return null;
  try {
    const url = new URL(input.trim());
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
      url.pathname.replace(/\/$/, '') !== '/.netlify/identity') return null;
    return `${url.origin}/.netlify/identity`;
  } catch {
    return null;
  }
}

function verifiedIdentity(user) {
  const email = normalizeCustomerEmail(user?.email);
  if (!validCustomerEmail(email) || typeof user?.id !== 'string' || !user.id || user.id.length > 128 ||
    typeof user.confirmed_at !== 'string' || !Number.isFinite(Date.parse(user.confirmed_at))) return null;
  const name = user.user_metadata?.full_name ?? user.user_metadata?.name;
  return { id: user.id, email, name: typeof name === 'string' ? name.trim().slice(0, 100) : '' };
}

// Authenticate the existing storefront session against the live GoTrue user record.
// No local JWT decoding or client-supplied profile metadata is used for authorization.
export function createCustomerIdentity({ baseUrl, fetchImpl = globalThis.fetch } = {}) {
  const base = providerUrl(baseUrl);
  if (!base) return null;

  async function call(path, token) {
    const headers = { Accept: 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    try {
      const response = await fetchImpl(`${base}${path}`, {
        headers, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000),
      });
      if (response.status >= 500) {
        throw new CustomerIdentityError(503, 'Account sign-in is temporarily unavailable. Please try again.');
      }
      return response;
    } catch (error) {
      if (error instanceof CustomerIdentityError) throw error;
      throw new CustomerIdentityError(503, 'Account sign-in is temporarily unavailable. Please try again.');
    }
  }

  async function requireConfirmation() {
    const response = await call('/settings');
    const settings = await response.json().catch(() => null);
    if (!response.ok || settings?.autoconfirm !== false) {
      throw new CustomerIdentityError(503, 'Customer accounts are temporarily unavailable.');
    }
    return settings;
  }

  async function userFor(token) {
    const response = await call('/user', token);
    if (!response.ok) return null;
    return verifiedIdentity(await response.json().catch(() => null));
  }

  async function getCustomer(request) {
    const token = readSessionCookie(request);
    if (!token) return null;
    const [customer] = await Promise.all([userFor(token), requireConfirmation()]);
    return customer;
  }

  return {
    getCustomer,
    async supportsStorefrontSignIn() {
      const settings = await requireConfirmation();
      return settings.external?.google === true;
    },
  };
}

export function identityUrlForDeploy(context) {
  const production = providerUrl(process.env.CUSTOMER_IDENTITY_URL)
    ?? providerUrl(`${context?.site?.url?.replace(/\/$/, '') ?? ''}/.netlify/identity`);
  if (context?.deploy?.published === true && context.deploy.context === 'production') return production;
  const preview = providerUrl(process.env.CUSTOMER_IDENTITY_PREVIEW_URL);
  return preview !== production ? preview : null;
}

export function createStorefrontCustomerIdentity(context) {
  return createCustomerIdentity({ baseUrl: identityUrlForDeploy(context) });
}

export async function getVerifiedCustomer(request, context) {
  const identity = createStorefrontCustomerIdentity(context);
  return identity ? await identity.getCustomer(request).catch(() => null) : null;
}
