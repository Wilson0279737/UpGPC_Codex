import { Outlet, Route, Routes } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import Layout from './components/Layout';
import SeoManager from './components/SeoManager';
import AboutPage from './pages/AboutPage';
import ContactPage from './pages/ContactPage';
import HomePage from './pages/HomePage';
import ProductsPage from './pages/ProductsPage';
import ServicesPage from './pages/ServicesPage';
import NotFoundPage from './pages/NotFoundPage';

const AccountPage = lazy(() => import('./pages/AccountPage'));
const CustomerOrdersPage = lazy(() => import('./pages/CustomerOrdersPage'));
const CustomBuildPage = lazy(() => import('./pages/CustomBuildPage'));
const CustomBuildOrderPage = lazy(() => import('./pages/CustomBuildOrderPage'));
const CustomBuildCheckoutPage = lazy(() => import('./pages/CustomBuildCheckoutPage'));
const CustomBuildManagePage = lazy(() => import('./pages/CustomBuildManagePage'));
const PoliciesPage = lazy(() => import('./pages/PoliciesPage'));

function App() {
  return (
    <Routes>
      <Route path="/custom-build/checkout" element={<Suspense fallback={<p role="status" className="mx-auto max-w-3xl px-6 py-10">Opening checkout…</p>}><SeoManager /><CustomBuildCheckoutPage /></Suspense>} />
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="/services" element={<ServicesPage />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/account" element={<Suspense fallback={<p role="status" className="mx-auto max-w-6xl px-6 py-32">Opening your account…</p>}><AccountPage /></Suspense>} />
        <Route element={<Suspense fallback={<p role="status" className="mx-auto max-w-6xl px-6 py-32">Loading page…</p>}><Outlet /></Suspense>}>
          <Route path="/account/orders" element={<CustomerOrdersPage />} />
          <Route path="/custom-build" element={<CustomBuildPage />} />
          <Route path="/custom-build/order" element={<CustomBuildOrderPage />} />
          <Route path="/custom-build/manage" element={<CustomBuildManagePage />} />
          <Route path="/policies" element={<PoliciesPage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default App;
