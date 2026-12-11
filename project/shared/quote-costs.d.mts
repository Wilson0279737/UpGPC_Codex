export type QuoteCostBudget = {
  shippingCostCents: number;
  otherCostCents: number;
  paymentFeeReserveCents: number;
};

export function minimumPaymentFeeReserveCents(depositCents: number, totalCents: number): number;

export function quoteContributionCents(quote: {
  totalCents: number;
  taxCents: number;
  parts: readonly { landedCostCents: number }[];
  costBudget: QuoteCostBudget;
}): number;
