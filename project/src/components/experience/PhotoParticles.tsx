import { useEffect, useId, useRef, useState } from 'react';

type PhotoParticlesProps = {
  mode: 'portrait' | 'dither';
  src: string;
  alt: string;
  enabled: boolean;
};

type Point = {
  x: number;
  y: number;
  z: number;
  color: string;
  light: string;
  dx: number;
  dy: number;
  vx: number;
  vy: number;
  scatter: number;
};

const clamp = (value: number, minimum = 0, maximum = 1) => Math.max(minimum, Math.min(maximum, value));

/** Real photo pixels, projected in depth. The image remains the no-JS / low-motion fallback. */
export default function PhotoParticles({ mode, src, alt, enabled }: PhotoParticlesProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const replayRef = useRef<() => void>(() => undefined);
  const [ready, setReady] = useState(false);
  const hintId = useId();

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    setReady(false);
    if (!enabled || !stage || !canvas) return;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) return;

    let disposed = false;
    let visible = false;
    let loaded = false;
    let width = 1;
    let height = 1;
    let cell = 4;
    let points: Point[] = [];
    let frame = 0;
    let lastTime = 0;
    let yaw = 0;
    let pitch = 0;
    let burst = 0;
    let targetBurst = 0;
    let impulseUntil = 0;
    const pointer = { x: 0, y: 0, active: false };
    const photo = new Image();
    photo.decoding = 'async';

    function queue() {
      if (!disposed && visible && loaded && !document.hidden && !frame) frame = requestAnimationFrame(draw);
    }

    function readScroll() {
      if (!visible || mode !== 'dither') return;
      const bounds = stage!.getBoundingClientRect();
      const progress = clamp((window.innerHeight - bounds.top) / (window.innerHeight + bounds.height));
      // The image is whole on entry, becomes light as it passes, and settles again.
      const wave = clamp((progress - 0.43) / 0.48);
      targetBurst = Math.sin(wave * Math.PI) ** 2;
      queue();
    }

    function draw(time: number) {
      frame = 0;
      if (disposed || !visible || !loaded || document.hidden) return;
      const step = lastTime ? clamp((time - lastTime) / 16.67, 0.2, 2) : 1;
      lastTime = time;
      const replaying = time < impulseUntil;
      const normalizedX = pointer.active ? (pointer.x / width - 0.5) * 2 : 0;
      const normalizedY = pointer.active ? (pointer.y / height - 0.5) * 2 : 0;
      const targetYaw = mode === 'portrait' ? normalizedX * 0.19 + (replaying ? Math.sin(time / 170) * 0.12 : 0) : 0;
      const targetPitch = mode === 'portrait' ? normalizedY * 0.14 : 0;
      const currentBurstTarget = replaying ? Math.sin(clamp((impulseUntil - time) / 1100) * Math.PI) : targetBurst;
      yaw += (targetYaw - yaw) * Math.min(0.18, 0.09 * step);
      pitch += (targetPitch - pitch) * Math.min(0.18, 0.09 * step);
      burst += (currentBurstTarget - burst) * Math.min(0.25, 0.12 * step);
      context!.fillStyle = '#090817';
      context!.fillRect(0, 0, width, height);

      const sinYaw = Math.sin(yaw);
      const cosYaw = Math.cos(yaw);
      const sinPitch = Math.sin(pitch);
      const cosPitch = Math.cos(pitch);
      const repelRadius = Math.min(width, height) * 0.23;
      let energy = Math.abs(targetYaw - yaw) + Math.abs(targetPitch - pitch) + Math.abs(currentBurstTarget - burst);

      for (const point of points) {
        const rx = point.x * cosYaw + point.z * sinYaw;
        const rz = point.z * cosYaw - point.x * sinYaw;
        const ry = point.y * cosPitch - rz * sinPitch;
        const depth = rz * cosPitch + point.y * sinPitch;
        const perspective = 800 / (800 - depth);
        const baseX = rx * perspective + width / 2;
        const baseY = ry * perspective + height / 2;
        const fromX = baseX - (pointer.active ? pointer.x : width / 2);
        const fromY = baseY - (pointer.active ? pointer.y : height / 2);
        const distance = Math.hypot(fromX, fromY) || 1;
        const force = mode === 'portrait' && (pointer.active || replaying)
          ? clamp(1 - distance / repelRadius) * (replaying ? 40 : 24)
          : 0;
        point.vx = (point.vx + ((fromX / distance) * force - point.dx) * 0.065 * step) * Math.pow(0.78, step);
        point.vy = (point.vy + ((fromY / distance) * force - point.dy) * 0.065 * step) * Math.pow(0.78, step);
        point.dx += point.vx * step;
        point.dy += point.vy * step;
        energy += (Math.abs(point.vx) + Math.abs(point.vy)) / Math.max(1, points.length);

        const expansion = mode === 'dither' ? burst * point.scatter : 0;
        const x = baseX + point.dx + point.x * expansion;
        const y = baseY + point.dy + point.y * expansion * 0.6;
        const size = Math.max(1.2, cell * 0.72 * perspective * (1 - burst * 0.18));
        context!.fillStyle = burst > 0.2 && mode === 'dither' ? point.light : point.color;

        if (mode === 'dither' && burst > 0.03) {
          const angle = Math.atan2(point.y, point.x);
          const length = burst * (10 + point.scatter * 32);
          context!.globalAlpha = 0.72;
          context!.strokeStyle = point.light;
          context!.lineWidth = Math.max(0.6, size * 0.42);
          context!.beginPath();
          context!.moveTo(x, y);
          context!.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
          context!.stroke();
          context!.globalAlpha = 1;
        }

        context!.beginPath();
        context!.arc(x, y, size / 2, 0, Math.PI * 2);
        context!.fill();
      }

      if (replaying || energy > 0.003) queue();
    }

    function sample() {
      if (!loaded || disposed) return;
      const bounds = stage!.getBoundingClientRect();
      width = Math.max(1, bounds.width);
      height = Math.max(1, bounds.height);
      const resolution = Math.min(window.devicePixelRatio || 1, 2);
      canvas!.width = Math.round(width * resolution);
      canvas!.height = Math.round(height * resolution);
      context!.setTransform(resolution, 0, 0, resolution, 0, 0);
      // About 3,000–5,000 desktop points, about 1,700 on narrow screens.
      const columns = width < 500 ? 48 : 80;
      const rows = Math.max(16, Math.round(columns * height / width));
      const sampleCanvas = document.createElement('canvas');
      sampleCanvas.width = columns;
      sampleCanvas.height = rows;
      const sampler = sampleCanvas.getContext('2d', { willReadFrequently: true });
      if (!sampler) return;
      const cover = Math.max(columns / photo.naturalWidth, rows / photo.naturalHeight);
      sampler.drawImage(photo, (columns - photo.naturalWidth * cover) / 2, (rows - photo.naturalHeight * cover) / 2, photo.naturalWidth * cover, photo.naturalHeight * cover);
      let pixels: Uint8ClampedArray;
      try { pixels = sampler.getImageData(0, 0, columns, rows).data; }
      catch { setReady(false); return; }
      cell = width / columns;
      points = [];
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < columns; x++) {
          const at = (y * columns + x) * 4;
          const red = pixels[at];
          const green = pixels[at + 1];
          const blue = pixels[at + 2];
          const luma = (red * 0.21 + green * 0.72 + blue * 0.07) / 255;
          const seed = ((x * 17 + y * 31) % 97) / 97;
          points.push({
            x: (x + 0.5) * cell - width / 2,
            y: (y + 0.5) * height / rows - height / 2,
            z: mode === 'portrait' ? (luma - 0.5) * 72 + (seed - 0.5) * 10 : 0,
            color: `rgb(${red},${green},${blue})`,
            light: `rgb(${Math.round(Math.min(255, red + 48))},${Math.round(Math.min(255, green + 34))},${Math.round(Math.min(255, blue + 65))})`,
            dx: 0, dy: 0, vx: 0, vy: 0, scatter: 0.28 + seed * 1.4,
          });
        }
      }
      setReady(true);
      readScroll();
      queue();
    }

    const move = (event: PointerEvent) => {
      const bounds = stage.getBoundingClientRect();
      pointer.x = event.clientX - bounds.left;
      pointer.y = event.clientY - bounds.top;
      pointer.active = true;
      queue();
    };
    const leave = () => { pointer.active = false; queue(); };
    const lift = (event: PointerEvent) => { if (event.pointerType !== 'mouse') leave(); };
    const cancelFrame = () => { cancelAnimationFrame(frame); frame = 0; lastTime = 0; };
    const visibility = () => { if (document.hidden) cancelFrame(); else queue(); };
    const intersection = new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting);
      if (visible) { readScroll(); queue(); } else cancelFrame();
    }, { threshold: 0.01 });
    const resize = new ResizeObserver(sample);
    intersection.observe(stage);
    resize.observe(stage);
    stage.addEventListener('pointermove', move, { passive: true });
    stage.addEventListener('pointerdown', move, { passive: true });
    stage.addEventListener('pointerup', lift);
    stage.addEventListener('pointerleave', leave);
    stage.addEventListener('pointercancel', leave);
    window.addEventListener('scroll', readScroll, { passive: true });
    document.addEventListener('visibilitychange', visibility);
    replayRef.current = () => { impulseUntil = performance.now() + 1100; pointer.active = false; queue(); };
    photo.onload = () => { if (!disposed) { loaded = true; sample(); } };
    photo.onerror = () => { if (!disposed) setReady(false); };
    photo.src = src;

    return () => {
      disposed = true;
      cancelFrame();
      intersection.disconnect();
      resize.disconnect();
      stage.removeEventListener('pointermove', move);
      stage.removeEventListener('pointerdown', move);
      stage.removeEventListener('pointerup', lift);
      stage.removeEventListener('pointerleave', leave);
      stage.removeEventListener('pointercancel', leave);
      window.removeEventListener('scroll', readScroll);
      document.removeEventListener('visibilitychange', visibility);
      photo.onload = null;
      photo.onerror = null;
      replayRef.current = () => undefined;
    };
  }, [enabled, mode, src]);

  return <div className={`exp-particles exp-particles--${mode}`}>
    <div ref={stageRef} className="exp-particles-stage" style={{ position: 'relative', aspectRatio: '4 / 3', overflow: 'hidden', background: '#090817', touchAction: 'pan-y' }}>
      <img src={src} alt={alt} width="1600" height="1200" loading="lazy" decoding="async" style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover', opacity: ready && enabled ? 0 : 1 }} />
      <canvas ref={canvasRef} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: ready && enabled ? 1 : 0, pointerEvents: 'none' }} />
    </div>
    <div className="exp-particle-controls">
      <p id={hintId} className="exp-interaction-hint">{enabled ? mode === 'portrait' ? 'Move across the photograph, or play the motion below.' : 'Scroll to scatter the photograph into light, or try a burst.' : 'Photo motion is paused.'}</p>
      <button className="exp-particle-replay exp-small-button" type="button" disabled={!enabled || !ready} aria-describedby={hintId} onClick={() => replayRef.current()}>{mode === 'portrait' ? 'Play point motion' : 'Burst into light'}</button>
    </div>
  </div>;
}
