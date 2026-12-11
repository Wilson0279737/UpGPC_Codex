import assert from 'node:assert/strict';
import test from 'node:test';
import { minimumPaymentFeeReserveCents, quoteContributionCents } from '../shared/quote-costs.mjs';

const quote = {
  totalCents: 15_000,
  taxCents: 900,
  parts: [{ landedCostCents: 4_000 }, { landedCostCents: 4_450 }],
  costBudget: { shippingCostCents: 1_350, otherCostCents: 2_000, paymentFeeReserveCents: 1_100 },
};

test('reserves a fixed fee and rounds the percentage up for both installments', () => {
  assert.equal(minimumPaymentFeeReserveCents(10_000, 20_000), 1_100);
  assert.equal(minimumPaymentFeeReserveCents(9_999, 20_000), 1_101);
  assert.equal(minimumPaymentFeeReserveCents(1, 2), 102);

  for (const [deposit, total] of [[0, 100], [100, 100], [101, 100], [-1, 100], [1.5, 100], [1, Infinity]]) {
    assert.ok(Number.isNaN(minimumPaymentFeeReserveCents(deposit, total)));
  }
});

test('deducts landed costs, shipping, other costs and payment fees and excludes tax from revenue', () => {
  assert.equal(quoteContributionCents(quote), 1_200);
  assert.equal(quoteContributionCents({ ...quote, totalCents: 13_800 }), 0);
  assert.equal(quoteContributionCents({ ...quote, totalCents: 13_400 }), -400);
});

test('rejects missing, fractional, negative, and out-of-range amounts', () => {
  for (const invalid of [
    { ...quote, costBudget: undefined },
    { ...quote, costBudget: { ...quote.costBudget, paymentFeeReserveCents: -1 } },
    { ...quote, parts: [{ landedCostCents: 1.5 }] },
    { ...quote, parts: [null] },
    { ...quote, parts: [{ landedCostCents: Number.MAX_SAFE_INTEGER + 1 }] },
    { ...quote, parts: [{ landedCostCents: Number.MAX_SAFE_INTEGER }, { landedCostCents: Number.MAX_SAFE_INTEGER }] },
    { ...quote, taxCents: quote.totalCents + 1 },
  ]) {
    assert.ok(Number.isNaN(quoteContributionCents(invalid)));
  }
});
