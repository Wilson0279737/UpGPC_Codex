import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.tsx';
import { AuthProvider } from './auth/AuthProvider';
import './index.css';
import './storefront.css';
import './components/agency.css';
import './components/brand-loading.css';

const app = (
  <StrictMode>
    {/* URL-backed search inputs must commit each keystroke synchronously. */}
    <BrowserRouter useTransitions={false}>
      <AuthProvider><App /></AuthProvider>
    </BrowserRouter>
  </StrictMode>
);
const root = document.getElementById('root')!;
const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
// URL-driven filters, old PC modal links and identity callback hashes can differ
// from the canonical prebuilt document. Accounts can also read sessionStorage.
const canHydrate = root.dataset.prerendered === pathname && pathname !== '/account'
  && !window.location.search && !window.location.hash;
if (canHydrate) hydrateRoot(root, app);
else createRoot(root).render(app);
