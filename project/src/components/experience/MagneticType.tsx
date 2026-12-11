import { useEffect, useRef } from 'react';

type Letter = { x: number; y: number; vx: number; vy: number; tx: number; ty: number };
export default function MagneticType({ enabled }: { enabled: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const impulse = useRef<() => void>(() => {});
  useEffect(() => {
    const element = heading.current;
    if (!element) return;
    const letters = Array.from(element.querySelectorAll<HTMLElement>('[data-letter]'));
    letters.forEach(letter => { letter.style.transform = ''; });
    if (!enabled) return;
    const bodies: Letter[] = letters.map(() => ({ x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0 }));
    let frame = 0; let timeout = 0;
    const draw = () => {
      let moving = false;
      bodies.forEach((body, index) => {
        body.vx = (body.vx + (body.tx - body.x) * .11) * .72;
        body.vy = (body.vy + (body.ty - body.y) * .11) * .72;
        body.x += body.vx; body.y += body.vy;
        letters[index].style.transform = `translate3d(${body.x}px,${body.y}px,0) rotate(${body.x * .08}deg)`;
        moving ||= Math.abs(body.tx - body.x) + Math.abs(body.ty - body.y) + Math.abs(body.vx) + Math.abs(body.vy) > .1;
      });
      frame = moving ? requestAnimationFrame(draw) : 0;
    };
    const queue = () => { if (!frame) frame = requestAnimationFrame(draw); };
    const reset = () => { bodies.forEach(body => { body.tx = 0; body.ty = 0; }); queue(); };
    const move = (event: PointerEvent) => {
      letters.forEach((letter, index) => {
        const bounds = letter.getBoundingClientRect(); const body = bodies[index];
        const dx = bounds.left + bounds.width / 2 - body.x - event.clientX;
        const dy = bounds.top + bounds.height / 2 - body.y - event.clientY;
        const distance = Math.hypot(dx, dy); const force = Math.max(0, 1 - distance / 145) * 58;
        body.tx = dx / Math.max(distance, 1) * force; body.ty = dy / Math.max(distance, 1) * force;
      }); queue();
    };
    impulse.current = () => {
      bodies.forEach((body, index) => { body.tx = Math.sin(index * 3) * 32; body.ty = (index % 2 ? -1 : 1) * 30; }); queue();
      window.clearTimeout(timeout); timeout = window.setTimeout(reset, 500);
    };
    const lift = (event: PointerEvent) => { if (event.pointerType !== 'mouse') reset(); };
    element.addEventListener('pointerup', lift); element.addEventListener('pointermove', move); element.addEventListener('pointerleave', reset); element.addEventListener('pointercancel', reset);
    const observer = new IntersectionObserver(entries => { if (!entries[0].isIntersecting) { cancelAnimationFrame(frame); frame = 0; bodies.forEach((body, index) => { body.x = body.y = body.tx = body.ty = body.vx = body.vy = 0; letters[index].style.transform = ''; }); } });
    observer.observe(element);
    return () => { element.removeEventListener('pointerup', lift); element.removeEventListener('pointermove', move); element.removeEventListener('pointerleave', reset); element.removeEventListener('pointercancel', reset); observer.disconnect(); cancelAnimationFrame(frame); clearTimeout(timeout); impulse.current = () => {}; };
  }, [enabled]);
  return <section id="magnetic-type" className="exp-section exp-magnetic" aria-labelledby="magnetic-title">
    <p className="exp-eyebrow">Space for your next chapter</p>
    <h2 id="magnetic-title" ref={heading} className="exp-magnetic-heading"><span className="sr-only">Room to play.</span><span aria-hidden="true">{['ROOM', 'TO PLAY.'].map(word => <span className="exp-word" key={word}>{Array.from(word).map((letter, index) => <span data-letter key={index}>{letter === ' ' ? '\u00a0' : letter}</span>)}</span>)}</span></h2>
    <div className="exp-magnetic-bottom"><p>Bring your games, your questions, and your budget. Let’s find a setup that fits.</p><button type="button" className="exp-small-button" onClick={() => impulse.current()} disabled={!enabled}>Make some space</button></div>
    <p className="exp-caption">Move your pointer across the letters, or use the button.</p>
  </section>;
}
