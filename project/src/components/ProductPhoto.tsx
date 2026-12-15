import { useRef, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { useShopMotion } from './experience/useExperienceMotion';
import ParticleLayer from './experience/ParticleLayer';

export default function ProductPhoto({ src, alt }: { src: string; alt: string }) {
  const [inspect, setInspect] = useState(false);
  const motion = useShopMotion();
  const image = useRef<HTMLImageElement>(null);
  // Only sample local catalog photographs. The original always remains a real link.
  const reveal = motion?.enabled && inspect && src.startsWith('/') && !src.startsWith('//');

  return (
    <>
      <div className={'agency-inspect' + (inspect ? ' is-inspecting' : '')}>
        <a
          href={src}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={'Open full-size photograph of ' + alt}
          style={{ touchAction: inspect ? 'pan-y pinch-zoom' : 'manipulation' }}
          onPointerMove={(event) => {
            if (!inspect) return;
            const rect = event.currentTarget.getBoundingClientRect();
            const x = ((event.clientX - rect.left) / rect.width) * 100;
            const y = ((event.clientY - rect.top) / rect.height) * 100;
            if (image.current) image.current.style.transformOrigin = x + '% ' + y + '%';
          }}
        >
          <img ref={image} src={src} alt={alt} width="720" height="960" {...{ fetchpriority: 'high' }} />
          {reveal && <ParticleLayer mode="dither" />}
        </a>
      </div>
      <button
        className="agency-inspect-button studio-button-secondary"
        type="button"
        aria-pressed={inspect}
        onClick={() => {
          if (!inspect) image.current?.style.removeProperty('transform-origin');
          setInspect(!inspect);
        }}
      >
        {inspect ? <Minimize2 size={18} aria-hidden="true" /> : <Maximize2 size={18} aria-hidden="true" />}
        {inspect ? 'Show whole photo' : 'Inspect photo detail'}
      </button>
    </>
  );
}
