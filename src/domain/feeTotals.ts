/**
 * Monetary composition used by the quick notarial calculator.
 * VAT is calculated on notary fees only, matching the current product rule.
 * The tax base for reimbursed expenses/disbursements must be validated separately
 * against the applicable invoicing and VAT rules before broadening this base.
 */
export const NOTARY_VAT_RATE_PERCENT = 19;

function validNonNegativeAmount(value: number | undefined): value is number {
  return typeof value === 'number'
    && Number.isFinite(value)
    && value >= 0
    && value <= Number.MAX_SAFE_INTEGER;
}

export function calculateNotaryVat(notaryFee: number | undefined): number | undefined {
  if (!validNonNegativeAmount(notaryFee)) return undefined;
  return Number((notaryFee * NOTARY_VAT_RATE_PERCENT / 100).toFixed(4));
}

export function calculateFeeTotal(
  notaryFee: number | undefined,
  additionalFees: number,
): number | undefined {
  const vat = calculateNotaryVat(notaryFee);
  if (!validNonNegativeAmount(notaryFee) || vat === undefined || !validNonNegativeAmount(additionalFees)) return undefined;
  const total = notaryFee + vat + additionalFees;
  if (!Number.isFinite(total) || total > Number.MAX_SAFE_INTEGER) return undefined;
  return Number(total.toFixed(4));
}
