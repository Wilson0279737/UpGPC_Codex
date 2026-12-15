import { useEffect, useRef } from 'react';
import { useShopMotion } from './experience/useExperienceMotion';
import ResponsiveImage from './ui/ResponsiveImage';

export default function ServicePhoto() {
  const photo = useRef<HTMLDivElement>(null);
  const enabled = useShopMotion()?.enabled;

  useEffect(() => {
    const root = photo.current;
    const image = root?.querySelector('img');
    const canvas = root?.querySelector('canvas');
    if (!enabled || !root || !image || !canvas) return;

    let frame = 0;
    let last = -Infinity;
    const stop = () => {
      cancelAnimationFrame(frame);
      canvas.hidden = true;
    };

    // Only refract a small patch of the photograph. Concentric samples at
    // different magnifications produce the crests and troughs of a water drop.
    const ripple = (event: PointerEvent) => {
      const start = performance.now();
      if (
        !event.isPrimary ||
        !image.naturalWidth ||
        (event.type === 'pointermove' && (event.pointerType !== 'mouse' || start - last < 850))
      )
        return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      stop();
      last = start;

      const box = image.getBoundingClientRect();
      const x = event.clientX - box.left;
      const y = event.clientY - box.top;
      const radius = Math.min(155, box.width * 0.32);
      const scale = Math.min(image.naturalWidth / box.width, image.naturalHeight / box.height);
      // Match object-fit: cover with object-position: center.
      const cx = image.naturalWidth / 2 + (x - box.width / 2) * scale;
      const cy = image.naturalHeight / 2 + (y - box.height / 2) * scale;
      const resolution = Math.min(1.5, window.devicePixelRatio);
      const extent = Math.round(radius * resolution);
      if (canvas.width !== extent * 2) canvas.width = canvas.height = extent * 2;
      canvas.style.width = canvas.style.height = radius * 2 + 'px';
      canvas.style.transform = 'translate(' + (x - radius) + 'px,' + (y - radius) + 'px)';
      ctx.setTransform(extent, 0, 0, extent, extent, extent);
      canvas.hidden = false;

      const draw = (time: number) => {
        const t = Math.max(0, (time - start) / 800);
        if (t >= 1 || document.hidden) return stop();
        ctx.clearRect(-1, -1, 2, 2);
        const front = 1.35 * (1 - (1 - t) ** 2);
        const first = Math.min(1, front + 0.2);
        const strength = 0.095 * (1 - t) * Math.min(1, t * 14);
        for (let r = first; r > 0; r -= 0.023) {
          const delta = front - r;
          const amplitude = Math.exp(-12 * delta * delta) * Math.min(1, (1 - r) * 6);
          const zoom = 1 / (radius * scale * (1 + strength * amplitude * Math.sin(delta * 23)));
          ctx.save();
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, 2 * Math.PI);
          ctx.clip();
          // Map the whole srcset candidate, since naturalWidth is density-corrected
          // and the image buffer may contain a different number of pixels.
          ctx.drawImage(image, -cx * zoom, -cy * zoom, image.naturalWidth * zoom, image.naturalHeight * zoom);
          ctx.restore();
          if (delta > 0.55) break; // The center has already settled.
        }
        frame = requestAnimationFrame(draw);
      };
      frame = requestAnimationFrame(draw);
    };

    root.addEventListener('pointermove', ripple, { passive: true });
    root.addEventListener('pointerdown', ripple, { passive: true });
    window.addEventListener('resize', stop);
    document.addEventListener('visibilitychange', stop);
    return () => {
      stop();
      root.removeEventListener('pointermove', ripple);
      root.removeEventListener('pointerdown', ripple);
      window.removeEventListener('resize', stop);
      document.removeEventListener('visibilitychange', stop);
    };
  }, [enabled]);

  return (
    <div className="service-art" ref={photo}>
      <ResponsiveImage
        src="/optimized/hero-products-glamor.jpg"
        alt="Liquid cooling tubes and illuminated cables inside a gaming PC at the shop"
        sizes="(min-width: 1440px) 660px, (min-width: 800px) 46vw, 100vw"
        fetchPriority="high"
        loading="eager"
        draggable={false}
      />
      {enabled && <canvas hidden aria-hidden="true" />}
    </div>
  );
}
