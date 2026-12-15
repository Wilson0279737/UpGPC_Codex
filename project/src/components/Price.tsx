import { formatPcPrice } from '../config/inventory';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

// Michigan taxable in-store purchases. Keep the base listing and schema price unchanged.
// https://www.michigan.gov/taxes/business-taxes/sales-use-tax
export default function Price({ price }: { price?: number | null }) {
  const cents = typeof price === 'number' && Number.isFinite(price) ? Math.round(price * 100) : null;
  return (
    <span className="pc-cost">
      <strong>{formatPcPrice(price)}</strong>
      {cents !== null && (
        <small>Est. total {money.format((cents + Math.round(cents * 6 / 100)) / 100)} <span>incl. 6% tax</span></small>
      )}
    </span>
  );
}
