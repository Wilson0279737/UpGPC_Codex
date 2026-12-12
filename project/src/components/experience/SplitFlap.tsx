import { useEffect, useRef, useState, type CSSProperties } from 'react';
const words = ['PLAY', 'BUILD', 'REPAIR', 'UPGRADE'];
export default function SplitFlap({ enabled }: { enabled: boolean }) {
  const board = useRef<HTMLDivElement>(null);
  const [state, setState] = useState({ index: 0, previous: 0, count: 0 });
  const next = () => setState(current => ({ index: (current.index + 1) % words.length, previous: current.index, count: current.count + 1 }));
  useEffect(() => {
    if (!enabled || !board.current) return;
    let timer = 0; let visible = false;
    const update = () => { clearInterval(timer); if (visible && !document.hidden) timer = window.setInterval(next, 5000); };
    const observer = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; update(); }); observer.observe(board.current);
    document.addEventListener('visibilitychange', update);
    return () => { observer.disconnect(); clearInterval(timer); document.removeEventListener('visibilitychange', update); };
  }, [enabled]);
  return <section id="split-flap" className="exp-section exp-finale" aria-labelledby="flap-title">
    <p className="exp-eyebrow">Your next move</p><h2 id="flap-title">Whatever’s next.<br />Let’s make it happen.</h2>
    <div ref={board} className={`exp-flap-board ${enabled ? 'is-animated' : ''}`} role="img" aria-label={words[state.index]}>
      {Array.from(words[state.index].padEnd(7, ' ')).map((letter, index) => <span key={`${state.count}-${index}`} className="exp-flap" style={{ '--flip-delay': `${index * 45}ms` } as CSSProperties} aria-hidden="true"><span className="exp-flap-top"><b>{letter}</b></span><span className="exp-flap-bottom"><b>{letter}</b></span>{enabled && state.count > 0 && <><span className="exp-flap-leaf-top"><b>{words[state.previous].padEnd(7, ' ')[index]}</b></span><span className="exp-flap-leaf-bottom"><b>{letter}</b></span></>}<i /></span>)}
    </div>
    <div className="exp-finale-actions"><a href="/products" className="exp-button">Find your next PC</a><a href="/contact" className="exp-button exp-button--outline">Visit the shop</a><button type="button" onClick={next} className="exp-text-link">Flip the board</button></div>
    <p className="exp-finale-note">Buying, building, repairing, or upgrading? Start a conversation with Upgrade Gaming PCs + Repair in Swartz Creek.</p>
  </section>;
}
