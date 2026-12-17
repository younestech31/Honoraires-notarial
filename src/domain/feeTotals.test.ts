import { describe, expect, it } from 'vitest';
import { calculateFeeTotal, calculateNotaryVat, NOTARY_VAT_RATE_PERCENT } from './feeTotals';

describe('notarial VAT and fee totals', () => {
  it('uses the normal 19 percent rate for notary fees', () => {
    expect(NOTARY_VAT_RATE_PERCENT).toBe(19);
    expect(calculateNotaryVat(100000)).toBe(19000);
    expect(calculateNotaryVat(3750)).toBe(712.5);
  });

  it('does not calculate VAT when the notary fee is absent or invalid', () => {
    expect(calculateNotaryVat(undefined)).toBeUndefined();
    expect(calculateNotaryVat(-1)).toBeUndefined();
    expect(calculateNotaryVat(Number.POSITIVE_INFINITY)).toBeUndefined();
    expect(calculateNotaryVat(Number.NaN)).toBeUndefined();
  });

  it('adds treasury and other fees after VAT, without including them in the VAT base', () => {
    expect(calculateFeeTotal(100000, 250000)).toBe(369000);
  });

  it('does not publish a total when the notary fee or additional-fee sum is invalid', () => {
    expect(calculateFeeTotal(undefined, 100)).toBeUndefined();
    expect(calculateFeeTotal(1000, -1)).toBeUndefined();
    expect(calculateFeeTotal(1000, Number.POSITIVE_INFINITY)).toBeUndefined();
  });
});
