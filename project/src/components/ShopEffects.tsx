import { type ReactNode } from 'react';
import { MotionContext, useShopMotion, useExperienceMotion } from './experience/useExperienceMotion';
import Rig from './Rig';

export function ShopMotionProvider({ children }: { children: ReactNode }) {
  const motion = useExperienceMotion();
  return (
    <MotionContext.Provider value={motion}>
      <div data-agency-motion={motion.enabled ? 'on' : 'off'}>{children}</div>
    </MotionContext.Provider>
  );
}

export function MotionPreference() {
  const motion = useShopMotion();
  if (!motion?.ready) return <span className="agency-motion-setting">Motion settings</span>;
  if (motion.systemReduced) return <span className="agency-motion-setting">Motion reduced by device</span>;
  return (
    <button
      className="agency-motion-setting"
      type="button"
      onClick={motion.toggle}
      aria-pressed={motion.paused}
    >
      {motion.paused ? 'Enable decorative motion' : 'Pause decorative motion'}
    </button>
  );
}

const parts = [
  [
    'Graphics card (GPU)',
    'Draws the scenes in your games. Tell us the resolution of your monitor and which games you play.',
  ],
  ['Processor (CPU)', 'Runs the game logic, from tracking other players to simulating a crowd.'],
  ['Memory (RAM)', 'Gives games and other open programs room to work at the same time.'],
  ['Storage', 'Holds installed games and files. An SSD can shorten load times.'],
];

export function PartsExplainer() {
  return (
    <section id="exploded-view" className="agency-section parts-guide" aria-labelledby="parts-heading">
      <div>
        <p className="agency-kicker">Understanding the specs</p>
        <h2 id="parts-heading">Inside a gaming PC</h2>
        <dl>
          {parts.map(([name, text]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </div>
      <figure>
        <Rig />
        <figcaption>Illustrative build. Check each listing for its actual parts.</figcaption>
      </figure>
    </section>
  );
}
