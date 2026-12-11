import { useRef, useState, type CSSProperties } from 'react';
import { useSceneProgress } from './useExperienceMotion';

const layers = [
  { name: 'Case', detail: 'The home for every component', kind: 'case', x: -95, y: -70, z: -130 },
  { name: 'Motherboard', detail: 'Connects the whole system', kind: 'board', x: -40, y: -45, z: -55 },
  { name: 'Graphics', detail: 'Brings your games to life', kind: 'gpu', x: 65, y: 5, z: 40 },
  { name: 'Cooling', detail: 'Moves heat away from the hardware', kind: 'cooling', x: 30, y: -100, z: 95 },
  { name: 'Power', detail: 'Supplies the components', kind: 'power', x: 70, y: 110, z: 40 },
  { name: 'Side panel', detail: 'A closer look inside', kind: 'glass', x: 135, y: -15, z: 200 },
];

export default function ExplodedPC({ enabled }: { enabled: boolean }) {
  const section = useRef<HTMLElement>(null);
  const [separation, setSeparation] = useState(0);
  useSceneProgress(section, enabled, progress => {
    const open = progress < .52 ? Math.min(1, Math.max(0, (progress - .08) / .25)) : Math.max(0, 1 - (progress - .52) / .22);
    setSeparation(open);
  });
  const amount = separation;
  return <section ref={section} id="exploded-view" className="exp-section exp-build-section" aria-labelledby="build-title">
    <div className="exp-section-head"><div><p className="exp-eyebrow">Made of possibilities</p><h2 id="build-title">The whole is in<br />the details.</h2></div><p>A great setup starts with parts that work together. Take a look inside, then talk with us about the right system for you.</p></div>
    <div className="exp-blueprint">
      <div className="exp-blueprint-grid" aria-hidden="true" />
      <div className="exp-build-visual" role="img" aria-label="Illustrated desktop PC separating into case, motherboard, graphics, cooling, power supply and side panel">
        <div className="exp-pc-stack" style={{ '--open': amount } as CSSProperties}>
          {layers.map((layer, index) => <div key={layer.kind} className={`exp-pc-layer exp-pc-${layer.kind}`} style={{ '--layer-x': `${layer.x * amount}px`, '--layer-y': `${layer.y * amount}px`, '--layer-z': `${layer.z * amount}px`, '--layer-index': index } as CSSProperties}>
            {layer.kind === 'board' && <><i className="exp-chip" /><i className="exp-ram exp-ram-a" /><i className="exp-ram exp-ram-b" /><i className="exp-slot" /></>}
            {layer.kind === 'gpu' && <><i className="exp-fan" /><i className="exp-fan" /></>}
            {layer.kind === 'cooling' && <><i className="exp-fan" /><i className="exp-fan" /><i className="exp-fan" /></>}
            {layer.kind === 'power' && <i className="exp-power-grille" />}
            {layer.kind === 'case' && <><i className="exp-case-edge" /><i className="exp-case-feet" /></>}
          </div>)}
        </div>
      </div>
      <ul className="exp-build-labels">{layers.map(layer => <li key={layer.kind}><span>{layer.name}</span><small>{layer.detail}</small></li>)}</ul>
      <div className="exp-build-controls"><p>{enabled ? 'Scroll to separate the layers and bring them back together.' : 'Explore the parts at your own pace.'}</p><button type="button" className="exp-small-button" onClick={() => setSeparation(value => value > .5 ? 0 : 1)}>{separation > .5 ? 'Reassemble PC' : 'Separate parts'}</button></div>
    </div>
    <p className="exp-caption">Illustrative component layout. Exact components and appearance vary by system.</p>
  </section>;
}
