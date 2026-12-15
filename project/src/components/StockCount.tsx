import { useState } from 'react';
import { useShopMotion } from './experience/useExperienceMotion';

/** The old upper leaf falls away first, then the new lower leaf settles. */
function Digit({ value, animate }: { value: string; animate: boolean }) {
  const [leaf, setLeaf] = useState({ previous: value, current: value });
  if (value !== leaf.current) {
    setLeaf({ previous: animate ? leaf.current : value, current: value });
  }
  const changing = animate && leaf.previous !== value;
  return (
    <span className="stock-digit">
      <span>{value}</span>
      {changing && (
        <span key={value} className="stock-leaves">
          <span className="stock-lower-old">{leaf.previous}</span>
          <span className="stock-upper-old">{leaf.previous}</span>
          <span className="stock-lower-new">{value}</span>
        </span>
      )}
    </span>
  );
}

export default function StockCount({ count }: { count: number }) {
  const motion = useShopMotion();
  const value = count.toString().padStart(2, '0');
  return (
    <>
      <span className="stock-board" aria-hidden="true">
        {Array.from(value, (digit, index) => (
          <Digit key={value.length - index} value={digit} animate={Boolean(motion?.enabled)} />
        ))}
      </span>
      <span className="sr-only">{count}</span>
    </>
  );
}
