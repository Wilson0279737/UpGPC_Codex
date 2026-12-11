const nonnegativeCents = (value) => Number.isSafeInteger(value) && value >= 0;

export function minimumPaymentFeeReserveCents(depositCents, totalCents) {
  if (!nonnegativeCents(depositCents) || !nonnegativeCents(totalCents) ||
    depositCents === 0 || depositCents >= totalCents) return NaN;

  const balanceCents = totalCents - depositCents;
  // Reserve 5% and 50 cents for each installment independently.
  return Math.ceil(depositCents / 20) + Math.ceil(balanceCents / 20) + 100;
}

export function quoteContributionCents(quote) {
  if (!quote?.costBudget || !Array.isArray(quote.parts)) return NaN;
  const { totalCents, taxCents, parts, costBudget } = quote;
  const expenses = [
    taxCents,
    ...parts.map((part) => part?.landedCostCents),
    costBudget.shippingCostCents,
    costBudget.otherCostCents,
    costBudget.paymentFeeReserveCents,
  ];
  if (!nonnegativeCents(totalCents) || !expenses.every(nonnegativeCents) || taxCents > totalCents) return NaN;

  const contribution = expenses.reduce((remaining, expense) => remaining - expense, totalCents);
  return Number.isSafeInteger(contribution) ? contribution : NaN;
}
