import { Route, Routes } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import Layout from './components/Layout';
import AboutPage from './pages/AboutPage';
import ContactPage from './pages/ContactPage';
import HomePage from './pages/HomePage';
import ProductsPage from './pages/ProductsPage';
import ServicesPage from './pages/ServicesPage';
import NotFoundPage from './pages/NotFoundPage';
import ProductPage from './pages/ProductPage';
import ServicePage from './pages/ServicePage';
import VisitPage from './pages/VisitPage';
import PoliciesPage from './pages/PoliciesPage';

const AccountPage = lazy(() => import('./pages/AccountPage'));
const ExperiencePage = lazy(() => import('./pages/ExperiencePage'));

function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="/services" element={<ServicesPage />} />
        <Route path="/services/:serviceSlug" element={<ServicePage />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/products/:productId" element={<ProductPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/visit" element={<VisitPage />} />
        <Route path="/policies" element={<PoliciesPage />} />
        <Route path="/experience" element={<Suspense fallback={<p role="status" className="mx-auto max-w-6xl px-6 py-32">Opening the interactive showroom…</p>}><ExperiencePage /></Suspense>} />
        <Route path="/account" element={<Suspense fallback={<p role="status" className="mx-auto max-w-6xl px-6 py-32">Opening your account…</p>}><AccountPage /></Suspense>} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default App;
