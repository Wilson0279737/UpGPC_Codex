import { Route, Routes, useLocation } from 'react-router-dom';
import { lazy, Suspense, type ComponentType } from 'react';
import { LogoPulse } from './components/Brand';
import Layout from './components/Layout';
import { RouteBrandLoading, RouteLoadBoundary } from './components/RouteBrandLoading';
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
const LazyGuide = lazy(() => import('./pages/ExperiencePage'));

function App({ guide: ExperiencePage = LazyGuide }: { guide?: ComponentType }) {
  return (
    <>
    {useLocation().pathname === '/' && <LogoPulse scope="welcome" />}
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
        <Route path="/experience" element={<RouteLoadBoundary key="guide"><Suspense fallback={<RouteBrandLoading message="Opening the PC buying guide…"/>}><ExperiencePage /></Suspense></RouteLoadBoundary>} />
        <Route path="/account" element={<RouteLoadBoundary key="account"><Suspense fallback={<RouteBrandLoading message="Opening your account…"/>}><AccountPage /></Suspense></RouteLoadBoundary>} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
    </>
  );
}

export default App;
