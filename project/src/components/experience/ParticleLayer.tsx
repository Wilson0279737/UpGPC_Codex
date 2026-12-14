import { lazy, Suspense } from 'react';

// An interrupted transfer of this optional enhancement must never take the
// underlying shop or product photo (or its link) off the page.
const PhotoParticles = lazy(() => import('./PhotoParticles').catch(() => ({ default: () => <></> })));

export default function ParticleLayer({ mode }: { mode: 'portrait' | 'dither' }) {
  return <Suspense fallback={null}><PhotoParticles mode={mode} /></Suspense>;
}
