import { Outlet, useLocation, useNavigationType } from 'react-router-dom';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { ShopMotionProvider } from './ShopEffects';
import Footer from './Footer';
import Header from './Header';
import SeoManager from './SeoManager';
import { InventoryContext, useInventoryFeed } from '../config/storeInventory';
import { focusContent } from '../lib/navigation';

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const Layout = () => {
  const location = useLocation();
  const inventory = useInventoryFeed(location.pathname === '/' || /^\/(products|account)(\/|$)/.test(location.pathname));
  const navigationType = useNavigationType();
  const previousPath = useRef(location.pathname);
  const previousHash = useRef<string | null>(null);
  const positions = useRef(new Map<string, { left: number; top: number }>());

  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }

    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, []);

  useIsomorphicLayoutEffect(() => {
    const changedPage = previousPath.current !== location.pathname;
    const changedAnchor = previousHash.current !== location.hash ||
      (navigationType === 'PUSH' && location.state?.focusAnchor === true);
    const saved = positions.current.get(location.key);
    const returnToStart = navigationType !== 'POP' && location.state?.returnToStart === true;
    const frame = requestAnimationFrame(() => {
      let target: HTMLElement | null = null;
      try { target = location.hash && !location.hash.startsWith('#pc-') ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null; } catch { /* Ignore malformed incoming anchors. */ }
      if (navigationType === 'POP' && saved) window.scrollTo({ ...saved, behavior: 'auto' });
      else if (returnToStart) window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      else if (target && (changedPage || changedAnchor)) target.scrollIntoView();
      else if (changedPage) window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      // A deep link may already have opened a modal with its own focus.
      if (!document.querySelector('dialog[open]')) {
        if (returnToStart) focusContent(document.getElementById('main-content'));
        else if (changedPage) focusContent(target || document.getElementById('main-content'));
        else if (target && changedAnchor && navigationType !== 'POP') focusContent(target);
      }
      previousPath.current = location.pathname;
      previousHash.current = location.hash;
      remember();
    });
    const remember = () => {
      positions.current.set(location.key, { left: window.scrollX, top: window.scrollY });
      if (positions.current.size > 100) positions.current.delete(positions.current.keys().next().value as string);
    };
    window.addEventListener('scroll', remember, { passive: true });
    // Cleanup may already see the new page height. Keep the previous entry's
    // last scroll event instead of saving a position clamped to the next page.
    return () => { window.removeEventListener('scroll', remember); cancelAnimationFrame(frame); };
  }, [location.key, location.pathname, location.hash, location.state, navigationType]);

  useEffect(() => {
    const revealedElements = Array.from(document.querySelectorAll<HTMLElement>('.reveal'));

    if (!revealedElements.length) {
      return;
    }

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      revealedElements.forEach((element) => element.classList.add('is-visible'));
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      revealedElements.forEach((element) => element.classList.add('is-visible'));
    });

    return () => window.cancelAnimationFrame(frame);
  }, [location.pathname]);

  return (
    <InventoryContext.Provider value={inventory}>
    <ShopMotionProvider><div className="min-h-screen">
      <a href="#main-content" className="skip-link">Skip to main content</a>
      <SeoManager />
      <Header />
      <main id="main-content" tabIndex={-1} className="relative focus:outline-none">
        <div key={location.pathname} className="page-shell"
          data-route-enter={navigationType === 'PUSH' && previousPath.current !== location.pathname && !location.hash ? '' : undefined}>
          <Outlet />
        </div>
      </main>
      <Footer />
    </div></ShopMotionProvider>
    </InventoryContext.Provider>
  );
};

export default Layout;
