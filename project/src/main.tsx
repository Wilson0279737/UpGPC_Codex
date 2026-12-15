import { StrictMode, type ComponentType } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.tsx';
import { AuthProvider } from './auth/AuthProvider';
import './index.css';
import './storefront.css';
import './components/agency.css';
import './components/brand-loading.css';

const app = (guide?: ComponentType) => (
  <StrictMode>
    {/* URL-backed search inputs must commit each keystroke synchronously. */}
    <BrowserRouter useTransitions={false}>
      <AuthProvider><App guide={guide} /></AuthProvider>
    </BrowserRouter>
  </StrictMode>
);
const root = document.getElementById('root')!;
const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
// URL-driven filters, old PC modal links and identity callback hashes can differ
// from the canonical prebuilt document. Accounts can also read sessionStorage.
const canHydrate = root.dataset.prerendered === pathname && pathname !== '/account'
  && !window.location.search && !window.location.hash;
if (canHydrate && pathname === '/experience') {
  // A signed-out session can resolve while a lazy boundary is still hydrating.
  // Keep the static document and its normal links until we can hydrate with a
  // synchronous guide. Client-side navigation still loads this chunk on demand.
  void import('./pages/ExperiencePage').then(
    ({ default: Guide }) => hydrateRoot(root, app(Guide)),
    () => hydrateRoot(root, app()),
  );
} else if (canHydrate) hydrateRoot(root, app());
else createRoot(root).render(app());
