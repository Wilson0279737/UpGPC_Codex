import { useEffect, useRef, useState, type RefObject } from 'react';

export const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));

export function useExperienceMotion() {
  const [ready, setReady] = useState(false);
  const [systemReduced, setSystemReduced] = useState(true);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setSystemReduced(preference.matches);
    update();
    try { setPaused(window.localStorage.getItem('upgrade-showroom-motion') === 'paused'); } catch { /* Storage is optional. */ }
    setReady(true);
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);
  const toggle = () => setPaused(value => {
    try { window.localStorage.setItem('upgrade-showroom-motion', value ? 'enabled' : 'paused'); } catch { /* Storage is optional. */ }
    return !value;
  });
  return { ready, enabled: ready && !paused && !systemReduced, paused, systemReduced, toggle };
}

/** Scroll work is scheduled only while its section is visible, never in a perpetual loop. */
export function useSceneProgress<T extends HTMLElement>(ref: RefObject<T>, enabled: boolean, onProgress: (progress: number) => void) {
  const callback = useRef(onProgress);
  callback.current = onProgress;
  useEffect(() => {
    const element = ref.current;
    if (!element || !enabled) return;
    let visible = false;
    let frame = 0;
    const draw = () => {
      frame = 0;
      const bounds = element.getBoundingClientRect();
      const viewport = window.innerHeight;
      callback.current(clamp((viewport * .68 - bounds.top) / (bounds.height + viewport * .36)));
    };
    const queue = () => { if (visible && !frame) frame = window.requestAnimationFrame(draw); };
    const observer = new IntersectionObserver(entries => {
      visible = entries[0].isIntersecting;
      if (visible) queue();
      else if (frame) { window.cancelAnimationFrame(frame); frame = 0; }
    }, { rootMargin: '100px' });
    observer.observe(element);
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue, { passive: true });
    return () => {
      observer.disconnect(); window.removeEventListener('scroll', queue); window.removeEventListener('resize', queue);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [ref, enabled]);
}
