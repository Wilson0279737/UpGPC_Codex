import { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';

type Props = { mode: 'portrait' | 'dither' };
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Sample the displayed photo once. Leave it visible behind an inert canvas that
 * only draws while a pointer is moving or a short, deliberate burst is playing. */
export default function PhotoParticles({ mode }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [played, setPlayed] = useState(false);
  const [supported, setSupported] = useState(false);
  const replay = useRef<() => void>();
  useEffect(() => {
    const layer = canvas.current;
    const frame = layer?.parentElement;
    const image = frame?.querySelector('img');
    const ctx = layer?.getContext('2d');
    if (!ctx || !frame || !image || !layer || !window.ResizeObserver || !window.IntersectionObserver) return;
    const isPortrait = mode === 'portrait';
    const sample = document.createElement('canvas');
    const reader = sample.getContext('2d', { willReadFrequently: true });
    if (!reader) return;

    let width = 0, height = 0, pitch = 1, raf = 0;
    let visible = false, start = 0, last = 0, strength = 0;
    let trigger = !isPortrait;
    const pointer = { active: false, x: 0, y: 0 };
    const points: { x: number; y: number; seed: number; slope: number; color: string; threshold: number }[] = [];

    function queue() {
      if (!raf && visible && !document.hidden && points.length) raf = requestAnimationFrame(draw);
    }

    const prepare = () => {
      if (!image.naturalWidth || !visible) return;
      width = frame.clientWidth;
      height = frame.clientHeight;
      if (!width || !height) return;
      const scale = Math.min(window.devicePixelRatio || 1, 1.5);
      layer.width = Math.round(width * scale);
      layer.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      const limit = width < 500 || navigator.hardwareConcurrency <= 4 ? 2200 : 5400;
      const cols = Math.max(1, Math.round(Math.sqrt(limit * width / height)));
      const rows = Math.max(1, Math.round(limit / cols));
      pitch = width / cols;
      sample.width = cols;
      sample.height = rows;
      const fit = (isPortrait ? Math.max : Math.min)(cols / image.naturalWidth, rows / image.naturalHeight);
      const w = image.naturalWidth * fit, h = image.naturalHeight * fit;
      reader.drawImage(image, (cols - w) / 2, (rows - h) / 2, w, h);
      let pixels: Uint8ClampedArray;
      try { pixels = reader.getImageData(0, 0, cols, rows).data; } catch { return; }
      points.length = 0;
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const at = (y * cols + x) * 4;
          if (!pixels[at + 3]) continue;
          const threshold = bayer[(y % 4) * 4 + x % 4] / 16;
          const [r, g, b] = [pixels[at], pixels[at + 1], pixels[at + 2]];
          const light = (r * 0.21 + g * 0.72 + b * 0.07) / 255;
          const tint = light + 0.18 > threshold ? '#d8caff' : '#8f65f5';
          points.push({
            x: (x + 0.5) * pitch, y: (y + 0.5) * height / rows,
            threshold, slope: Math.sin(x * 1.17 + y * .17), seed: ((x * 17 + y * 31 + x * y * 3) % 97) / 97,
            color: isPortrait ? 'rgb(' + r + ',' + g + ',' + b + ')' : tint,
          });
        }
      }
      if (trigger || pointer.active) queue();
    };

    function draw(time: number) {
      raf = 0;
      if (trigger) { start = time; trigger = false; }
      const dt = last ? Math.min(64, time - last) : 16;
      last = time;
      const progress = start ? clamp((time - start) / (isPortrait ? 1250 : 530)) : 1;
      const wave = Math.sin(progress * Math.PI);
      strength += (Number(pointer.active) - strength) * (1 - Math.exp(-dt / 72));
      const radius = Math.min(width, height) * 0.29;
      const render = ctx!;
      render.clearRect(0, 0, width, height);
      if (progress === 1 && strength < .01 && !pointer.active) return;

      if (isPortrait) {
        render.globalAlpha = wave * .76;
        render.fillStyle = '#08090e';
        render.fillRect(0, 0, width, height);
        if (strength > .01) {
          const glow = render.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, radius);
          glow.addColorStop(0, '#09081b');
          glow.addColorStop(.55, '#100e29ed');
          glow.addColorStop(1, '#100e2900');
          render.globalAlpha = strength;
          render.fillStyle = glow;
          render.fillRect(pointer.x - radius, pointer.y - radius, 2 * radius, 2 * radius);
        }
      }
      for (const p of points) {
        if (isPortrait) {
          const dx = p.x - pointer.x, dy = p.y - pointer.y;
          const distance = Math.sqrt(dx * dx + dy * dy) || 1;
          const force = clamp(1 - distance / radius) * strength;
          if (force < .01 && wave < .01) continue;
          const spread = wave * wave * pitch * (p.seed - .5) * 3.3;
          const repulsion = force * force * radius * .45 / distance;
          const size = pitch * (.68 + p.threshold * .28);
          render.globalAlpha = clamp(wave * 2 + force * 2);
          render.fillStyle = p.color;
          render.fillRect(p.x + dx * repulsion + spread - size / 2,
            p.y + dy * repulsion + spread * p.slope - size / 2, size, size);
        } else {
          // An ordered threshold staggers the dissolve, then fans pixels outward
          // along the same axis as the incoming magnified photo.
          if (p.threshold > wave || p.seed < .22) continue;
          const distance = progress * (.18 + p.seed * .86);
          const x = p.x + (p.x - width / 2) * distance;
          const y = p.y + (p.y - height / 2) * distance;
          const size = pitch * (.2 + .55 * (1 - progress));
          render.globalAlpha = wave * .82;
          render.fillStyle = p.color;
          render.fillRect(x, y, size, size);
          if (p.seed > .86) {
            render.globalAlpha = wave * .4;
            render.fillRect(x, y, (width / 2 - x) * .1, 1);
          }
        }
      }
      if (progress < 1 || Math.abs(strength - Number(pointer.active)) > .01) queue();
    }

    const move = (event: PointerEvent) => {
      if (event.target !== image && event.target !== frame) { pointer.active = false; queue(); return; }
      const bounds = frame.getBoundingClientRect();
      pointer.x = event.clientX - bounds.left;
      pointer.y = event.clientY - bounds.top;
      pointer.active = true;
      queue();
    };
    const leave = () => { pointer.active = false; queue(); };
    const up = (event: PointerEvent) => { if (event.pointerType !== 'mouse') leave(); };
    const stop = () => {
      cancelAnimationFrame(raf);
      start = last = strength = raf = 0;
      pointer.active = false;
      ctx.clearRect(0, 0, width, height);
    };
    const visibility = () => { if (document.hidden) stop(); else if (trigger) queue(); };
    const observer = new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting);
      if (visible) prepare(); else stop();
    });
    const resize = new ResizeObserver(prepare);
    observer.observe(frame);
    resize.observe(frame);
    image.addEventListener('load', prepare);
    document.addEventListener('visibilitychange', visibility);
    if (isPortrait) {
      frame.addEventListener('pointermove', move, { passive: true });
      frame.addEventListener('pointerdown', move, { passive: true });
      frame.addEventListener('pointerup', up);
      frame.addEventListener('pointerleave', leave);
      frame.addEventListener('pointercancel', leave);
    }
    replay.current = () => { trigger = true; queue(); };
    setSupported(true);
    return () => {
      stop();
      observer.disconnect();
      resize.disconnect();
      image.removeEventListener('load', prepare);
      document.removeEventListener('visibilitychange', visibility);
      frame.removeEventListener('pointermove', move);
      frame.removeEventListener('pointerdown', move);
      frame.removeEventListener('pointerup', up);
      frame.removeEventListener('pointerleave', leave);
      frame.removeEventListener('pointercancel', leave);
      replay.current = undefined;
    };
  }, [mode]);

  return <>
    <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 h-full w-full pointer-events-none" />
    {mode === 'portrait' && supported && <button type="button" className="story-replay"
      onClick={() => { setPlayed(true); replay.current?.(); }}>
      <Sparkles aria-hidden="true" size={16} />
      {played ? 'Replay portrait' : 'Explore this photo in motion'}
    </button>}
  </>;
}
