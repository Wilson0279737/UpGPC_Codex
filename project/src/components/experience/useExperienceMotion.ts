import { createContext, startTransition, useContext, useEffect, useState } from 'react';

export const MotionContext = createContext<ReturnType<typeof useExperienceMotion> | null>(null);
export function useShopMotion() {
  return useContext(MotionContext);
}

export function useExperienceMotion() {
  const [ready, setReady] = useState(false);
  const [systemReduced, setSystemReduced] = useState(true);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setSystemReduced(preference.matches);
    // Let a slow, server-rendered buying guide hydrate before updating its
    // motion context. An urgent update here discards the readable HTML.
    startTransition(() => {
      update();
      try {
        setPaused(window.localStorage.getItem('upgrade-showroom-motion') === 'paused');
      } catch {
        /* Storage is optional. */
      }
      setReady(true);
    });
    if (!preference.addEventListener) {
      preference.addListener(update);
      return () => preference.removeListener(update);
    }
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);
  const toggle = () =>
    setPaused((value) => {
      try {
        window.localStorage.setItem('upgrade-showroom-motion', value ? 'enabled' : 'paused');
      } catch {
        /* Storage is optional. */
      }
      return !value;
    });
  return { ready, enabled: ready && !paused && !systemReduced, paused, systemReduced, toggle };
}
