import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Layers, Box, Plus, X } from 'lucide-react';
import { useShopMotion } from './experience/useExperienceMotion';
import { clamp01, ease, layers, pose, scrollAmount } from './homeMachineMotion';
import bounds from './rigBounds.json';
import './rig.css';

const focusPoints = {
  cooler: {
    x: 39,
    y: 40,
    name: 'Liquid cooling',
    text: 'Moves heat from the processor to the radiator at the top of the case.',
  },
  ram1: {
    x: 56,
    y: 40,
    name: 'Memory',
    text: 'Keeps data close by while you switch between a game, chat and other apps.',
  },
  gpu: {
    x: 40,
    y: 63,
    name: 'Graphics card',
    text: 'Renders each frame of the game and sends it to your monitor.',
  },
  intake: {
    x: 81,
    y: 50,
    name: 'Intake fans',
    text: 'Pull fresh air into the case to help cool the hardware.',
  },
};
type Part = keyof typeof focusPoints;
const percentage = (n: number) => ((n / 1232) * 100).toFixed(4) + '%';
const low = { fetchpriority: 'low' } as const;
const high = { fetchpriority: 'high' } as const;

export default function Rig({ hero = false }: { hero?: boolean }) {
  const motion = useShopMotion();
  const enabled = Boolean(motion?.enabled);
  const stage = useRef<HTMLDivElement>(null);
  const poster = useRef<HTMLImageElement>(null);
  const plane = useRef<HTMLDivElement>(null);
  const [load, setLoad] = useState(false);
  const [ready, setReady] = useState(false);
  const [broken, setBroken] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [part, setPart] = useState<Part | null>(null);
  const pointTouch = useRef<{ x: number; y: number; id: Part } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const start = useRef<{ x: number; y: number; initial: number } | null>(null);
  const progress = useRef(0);
  const controller = useRef<(value: number, immediate?: boolean) => void>();
  const loaded = useRef(new Set<string>());
  const manual = useRef<number | null>(null);

  // The hero is always a single responsive image first. The extra textures are
  // optional until a deliberate action on data-saving devices and detail pages.
  useEffect(() => {
    const image = poster.current;
    if (
      !image ||
      typeof image.decode !== 'function' ||
      !enabled ||
      !hero ||
      load ||
      (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    )
      return;
    let stopped = false;
    image
      .decode()
      .catch(() => {})
      .then(() => {
        if (!stopped && image.naturalWidth) setLoad(true);
      });
    return () => {
      stopped = true;
    };
  }, [enabled, hero, load]);

  useEffect(() => {
    const root = stage.current,
      scene = plane.current;
    if (!root || !scene) return;
    const pieces = Array.from(scene.querySelectorAll<HTMLElement>('.rig-piece'));
    const base = root.closest('.hero-main');
    let target = manual.current ?? 0;
    let ax = 0,
      ay = 0,
      dx = 0,
      dy = 0,
      frame = 0,
      last = 0;
    let visible = true;
    const draw = (time: number) => {
      frame = 0;
      const elapsed = last ? time - last : 16;
      last = time;
      const p = (progress.current = !ready ? 0 : enabled ? ease(progress.current, target, elapsed) : target);
      ax = enabled ? ease(ax, dx, elapsed) : 0;
      ay = enabled ? ease(ay, dy, elapsed) : 0;
      scene.style.transform =
        'perspective(1300px) rotateX(' +
        -ay * 4 +
        'deg) rotateY(' +
        ax * 6 +
        'deg) translate3d(' +
        p * 3 +
        '%,' +
        (-2 + p * 3) +
        '%,0) scale(' +
        (1.04 - p * 0.34) +
        ')';
      scene.dataset.open = String(ready && p > 0);
      root.dataset.separated = String(ready && p > 0.91);
      pieces.forEach((el, i) => {
        const { x, y, tilt } = pose(layers[i], p);
        el.style.transform =
          'translate3d(' + x * 100 + '%,' + y * 100 + '%,' + i * ax * 1.8 + 'px) rotate(' + tilt + 'deg)';
        if (layers[i].id === 'glass') {
          el.style.transform += ' rotateY(' + p * 42 + 'deg)';
        }
      });
      if (enabled && visible && ((ready && p !== target) || ax !== dx || ay !== dy))
        frame = requestAnimationFrame(draw);
      else last = 0;
    };
    const queue = () => {
      if (!frame && visible) frame = requestAnimationFrame(draw);
    };
    const adjust = (n: number, immediate = false) => {
      target = clamp01(n);
      if (immediate || !enabled) progress.current = target;
      if (target < 0.5) {
        if (root.querySelector('.rig-points :focus')) trigger.current?.focus({ preventScroll: true });
        setPart(null);
      }
      setExpanded(target >= 0.5);
      queue();
    };
    controller.current = adjust;
    let scrollFrame = 0;
    const follow = () => {
      scrollFrame = 0;
      if (!base || !ready || !enabled || !visible || start.current) return;
      const distance = -base.getBoundingClientRect().top;
      if (manual.current !== null) {
        // Leave an explicit choice in place until the illustration leaves view.
        return;
      }
      adjust(scrollAmount(distance, root.clientWidth));
    };
    const schedule = () => {
      if (visible && !scrollFrame) scrollFrame = requestAnimationFrame(follow);
    };
    const tilt = (event: globalThis.PointerEvent) => {
      if (event.pointerType !== 'mouse' || !enabled || !visible) return;
      const box = root.getBoundingClientRect();
      dx = clamp01((event.clientX - box.left) / box.width) * 2 - 1;
      dy = clamp01((event.clientY - box.top) / box.height) * 2 - 1;
      queue();
    };
    const reset = () => {
      dx = dy = 0;
      queue();
    };
    const observer =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            if (visible) {
              follow();
              queue();
            } else {
              if (hero && enabled && !root.contains(document.activeElement)) {
                manual.current = null;
                setPart(null);
              }
              cancelAnimationFrame(frame);
              frame = last = 0;
            }
          })
        : null;
    observer?.observe(root);
    if (enabled) {
      root.addEventListener('pointermove', tilt, { passive: true });
      root.addEventListener('pointerleave', reset);
      if (hero) {
        window.addEventListener('scroll', schedule, { passive: true });
        window.addEventListener('resize', schedule);
      }
    }

    adjust(manual.current ?? 0);
    follow();
    return () => {
      controller.current = undefined;
      observer?.disconnect();
      cancelAnimationFrame(frame);
      cancelAnimationFrame(scrollFrame);
      root.removeEventListener('pointermove', tilt);
      root.removeEventListener('pointerleave', reset);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [enabled, ready, hero]);

  const select = (amount: number, immediate = false) => {
    setLoad(true);
    setPart(null);
    manual.current = amount;
    controller.current?.(amount, immediate);
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || e.button !== 0 || broken || (e.target as HTMLElement).closest('button')) return;
    start.current = { x: e.clientX, y: e.clientY, initial: progress.current };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    const origin = start.current;
    if (!origin || !e.isPrimary || !enabled) return;
    const dx = e.clientX - origin.x;
    if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - origin.y)) {
      const delta = Math.abs(dx) / (e.currentTarget.clientWidth * 0.44);
      select(clamp01(origin.initial + (origin.initial > 0.5 ? -delta : delta)), true);
    }
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const origin = start.current;
    start.current = null;
    if (!origin || !e.isPrimary || broken) return;
    const distance = Math.hypot(e.clientX - origin.x, e.clientY - origin.y);
    if (distance < 8 || !enabled) select(expanded ? 0 : 1);
    else if (enabled) select(progress.current > 0.5 ? 1 : 0);
  };
  return (
    <div
      className="rig-stage"
      ref={stage}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        if (part) setPart(null);
        else if (expanded) {
          trigger.current?.focus({ preventScroll: true });
          select(0);
        }
      }}
    >
      <div className="rig-controls">
        {motion?.ready && !broken && (
          <button
            className="rig-trigger"
            type="button"
            ref={trigger}
            aria-expanded={expanded}
            aria-busy={expanded && !ready}
            onClick={() => select(expanded ? 0 : 1)}
          >
            {expanded ? <Box size={18} aria-hidden="true" /> : <Layers size={18} aria-hidden="true" />}
            {expanded ? (ready ? 'Reassemble PC' : 'Loading parts…') : 'Explode PC'}
          </button>
        )}
        {broken && <span>Illustrative build</span>}
        {part && expanded && (
          <div className="rig-note" role="status">
            <strong>{focusPoints[part].name}</strong> {focusPoints[part].text}
          </div>
        )}
      </div>
      <div
        className="rig-view"
        onPointerDown={down}
        onPointerMove={drag}
        onPointerUp={up}
        onPointerCancel={() => {
          if (start.current && manual.current !== null) select(expanded ? 1 : 0);
          start.current = null;
        }}
      >
        <div className="rig-orbit" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <div className="rig-plane" ref={plane}>
          <picture className="rig-poster">
            <source media="(max-width: 760px)" srcSet="/rig/compact.webp" />
            <img
              ref={poster}
              {...(hero ? high : low)}
              src={hero ? '/rig/assembled.webp' : '/rig/compact.webp'}
              alt="Illustrative gaming PC with a glass side, three graphics card fans and violet and cyan lighting"
              width="992"
              height="992"
              decoding="async"
              loading={hero ? 'eager' : 'lazy'}
              draggable="false"
            />
          </picture>
          {load &&
            !broken &&
            layers.map(({ id }) => {
              const [x, y, w, h] = bounds[id];
              return (
                <div className="rig-piece" key={id}>
                  <img
                    {...low}
                    src={'/rig/' + id + (id === 'glass' ? '.svg' : '.webp')}
                    alt=""
                    width={w}
                    height={h}
                    draggable="false"
                    style={{
                      left: percentage(x),
                      top: percentage(y),
                      width: percentage(w),
                      height: percentage(h),
                    }}
                    onLoad={() => {
                      loaded.current.add(id);
                      if (loaded.current.size === layers.length) setReady(true);
                    }}
                    onError={() => {
                      setBroken(true);
                      setReady(false);
                      manual.current = null;
                      controller.current?.(0);
                    }}
                  />
                </div>
              );
            })}
        </div>
        {expanded && ready && !broken && (
          <div className="rig-points">
            {(Object.keys(focusPoints) as Part[]).map((id) => {
              const item = focusPoints[id];
              const layer = layers.find((l) => l.id === id)!;
              return (
                <button
                  key={id}
                  type="button"
                  aria-label={item.name}
                  aria-expanded={part === id}
                  style={{
                    left: 53 + (item.x - 50 + layer.x * 100) * 0.7 + '%',
                    top: 51 + (item.y - 50 + layer.y * 100) * 0.7 + '%',
                  }}
                  onPointerDown={(e) => {
                    if (!e.isPrimary) return;
                    pointTouch.current =
                      e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY, id } : null;
                  }}
                  onPointerCancel={() => {
                    pointTouch.current = null;
                  }}
                  onPointerUp={(e) => {
                    // Browsers may suppress a compatibility click just after a swipe.
                    // Only a short stationary touch gets handled on release.
                    const t = pointTouch.current;
                    if (!e.isPrimary || e.pointerType !== 'touch' || t?.id !== id) return;
                    if (Math.hypot(t.x - e.clientX, t.y - e.clientY) < 10) setPart(part === id ? null : id);
                  }}
                  onClick={(e) => {
                    if (e.detail === 0 || pointTouch.current?.id !== id) setPart(part === id ? null : id);
                    pointTouch.current = null;
                  }}
                >
                  {part === id ? <X size={17} /> : <Plus size={17} />}
                  <span className="point-name">{item.name}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
