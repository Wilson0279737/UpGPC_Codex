import { useEffect, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';

type Body = { x: number; y: number; vx: number; vy: number; angle: number; spin: number; width: number; height: number };
export default function GravityHeadline({ enabled }: { enabled: boolean }) {
  const stage = useRef<HTMLDivElement>(null);
  const active = useRef<{ index: number; x: number; y: number; lastX: number; lastY: number; time: number } | null>(null);
  const bodies = useRef<Body[]>([]);
  const wake = useRef<() => void>(() => {});
  const reset = useRef<() => void>(() => {});
  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const letters = Array.from(element.querySelectorAll<HTMLElement>('[data-gravity-letter]'));
    let frame = 0; let visible = false; let previous = 0; let sleeping = 0; let runUntil = 0;
    const place = () => letters.forEach((letter, index) => {
      const body = bodies.current[index]; if (body) letter.style.transform = `translate(${body.x}px,${body.y}px) rotate(${body.angle}rad)`;
    });
    const initialise = () => {
      const width = element.clientWidth; const size = Math.min(110, (width - 44) / 4);
      bodies.current = letters.map((letter, index) => { letter.style.left = '0'; letter.style.top = '0'; letter.style.width = `${size}px`; letter.style.height = `${size}px`; letter.style.fontSize = `${size * .8}px`; return { x: (width - size * 4) / 2 + index * size, y: 28 + index * 5, vx: (index - 1.5) * .65, vy: 0, angle: 0, spin: (index % 2 ? 1 : -1) * .009, width: size, height: size }; }); place();
    };
    const draw = (time: number) => {
      const step = Math.min(2, (time - (previous || time - 16)) / 16.67); previous = time;
      const width = element.clientWidth, height = element.clientHeight;
      let energy = 0;
      bodies.current.forEach((body, index) => {
        if (active.current?.index === index) { energy += 10; return; }
        body.vy += .48 * step; body.x += body.vx * step; body.y += body.vy * step; body.angle += body.spin * step;
        if (body.y > height - body.height - 12) { body.y = height - body.height - 12; body.vy = Math.abs(body.vy) < 1.2 ? 0 : -Math.abs(body.vy) * .58; body.vx *= .96; body.spin *= .92; }
        if (body.x < 8) { body.x = 8; body.vx = Math.abs(body.vx) * .7; }
        if (body.x > width - body.width - 8) { body.x = width - body.width - 8; body.vx = -Math.abs(body.vx) * .7; }
        if (body.y < 4) { body.y = 4; body.vy = Math.abs(body.vy); }
        energy += Math.abs(body.vx) + Math.abs(body.vy) + Math.abs(body.spin);
      });
      for (let a = 0; a < bodies.current.length; a++) for (let b = a + 1; b < bodies.current.length; b++) {
        const one = bodies.current[a], two = bodies.current[b];
        const dx = two.x - one.x, dy = two.y - one.y, radius = one.width * .83, distance = Math.hypot(dx, dy);
        if (distance < radius && distance > .01 && active.current?.index !== a && active.current?.index !== b) {
          const push = (radius - distance) / 2; const nx = dx / distance, ny = dy / distance;
          one.x -= nx * push; one.y -= ny * push; two.x += nx * push; two.y += ny * push;
          const impact = (one.vx - two.vx) * nx + (one.vy - two.vy) * ny;
          if (impact > 0) { one.vx -= impact * nx * .7; one.vy -= impact * ny * .7; two.vx += impact * nx * .7; two.vy += impact * ny * .7; }
        }
      }
      place(); sleeping = energy < .55 ? sleeping + 1 : 0;
      if (visible && enabled && sleeping < 18 && time < runUntil) frame = requestAnimationFrame(draw); else { frame = 0; previous = 0; }
    };
    const run = () => { sleeping = 0; runUntil = performance.now() + 10000; if (visible && enabled && !frame) frame = requestAnimationFrame(draw); };
    initialise();
    wake.current = run; reset.current = () => { cancelAnimationFrame(frame); frame = 0; previous = 0; active.current = null; initialise(); run(); };
    const observer = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; if (visible) run(); else { cancelAnimationFrame(frame); frame = 0; previous = 0; } });
    observer.observe(element); const resize = new ResizeObserver(() => reset.current()); resize.observe(element);
    return () => { observer.disconnect(); resize.disconnect(); cancelAnimationFrame(frame); wake.current = () => {}; reset.current = () => {}; active.current = null; };
  }, [enabled]);
  const down = (event: PointerEvent<HTMLSpanElement>, index: number) => {
    if (!enabled) return;
    const body = bodies.current[index]; const bounds = stage.current?.getBoundingClientRect(); if (!body || !bounds) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    active.current = { index, x: event.clientX - bounds.left - body.x, y: event.clientY - bounds.top - body.y, lastX: event.clientX, lastY: event.clientY, time: event.timeStamp };
    body.vx = body.vy = 0; wake.current();
  };
  const move = (event: PointerEvent<HTMLSpanElement>) => {
    const drag = active.current, bounds = stage.current?.getBoundingClientRect(); if (!drag || !bounds) return;
    const body = bodies.current[drag.index]; const elapsed = Math.max(8, event.timeStamp - drag.time);
    body.x = Math.max(8, Math.min(bounds.width - body.width - 8, event.clientX - bounds.left - drag.x)); body.y = Math.max(4, Math.min(bounds.height - body.height - 12, event.clientY - bounds.top - drag.y));
    body.vx = Math.max(-22, Math.min(22, (event.clientX - drag.lastX) / elapsed * 16)); body.vy = Math.max(-22, Math.min(22, (event.clientY - drag.lastY) / elapsed * 16)); body.spin = body.vx * .008;
    drag.lastX = event.clientX; drag.lastY = event.clientY; drag.time = event.timeStamp; wake.current();
  };
  const release = () => { active.current = null; wake.current(); };
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!enabled || ![' ', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault(); bodies.current.forEach((body, index) => { body.vy = -10 - index; body.vx = event.key === 'ArrowLeft' ? -9 : event.key === 'ArrowRight' ? 9 : (index - 1.5) * 4; body.spin = (index % 2 ? 1 : -1) * .035; }); wake.current();
  };
  return <section id="gravity-headline" className="exp-section" aria-labelledby="gravity-title">
    <div className="exp-section-head"><div><p className="exp-eyebrow">A little hands-on time</p><h2 id="gravity-title">Made to be played with.</h2></div><p>That goes for this page, too. Grab a letter and give it a flick.</p></div>
    <div ref={stage} className="exp-gravity-stage" tabIndex={enabled ? 0 : -1} role="group" aria-label="Interactive PLAY letters" aria-describedby="gravity-help" onKeyDown={keys}>{Array.from('PLAY').map((letter, index) => <span key={index} data-gravity-letter aria-hidden="true" style={{ '--letter': index } as CSSProperties} onPointerDown={event => down(event, index)} onPointerMove={move} onPointerUp={release} onPointerCancel={release}>{letter}</span>)}<span className="exp-gravity-floor" aria-hidden="true" /></div>
    <div className="exp-surface-controls"><p id="gravity-help">Drag or flick a letter. With the box focused, use Space or the arrow keys.</p><button type="button" className="exp-small-button" onClick={() => reset.current()} disabled={!enabled}>Reset letters</button></div>
  </section>;
}
