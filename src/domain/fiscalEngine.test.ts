import { describe, expect, it } from 'vitest';
import { evaluateFiscalFees } from './fiscalEngine';

describe('2026 fiscal fee calculation scenarios', () => {
  it('calculates standard real-estate sale registration and publicity rights', () => {
    const result = evaluateFiscalFees({ scenario: 'immovable_sale', taxableBase: 10000000 });
    expect(result.registration.amount).toBe(500000);
    expect(result.publicity.amount).toBe(100000);
    expect(result.isComplete).toBe(true);
  });

  it('calculates 2.5 percent registration for a promise to sell', () => {
    const result = evaluateFiscalFees({ scenario: 'immovable_sale_promise', taxableBase: 8000000 });
    expect(result.registration.amount).toBe(200000);
    expect(result.publicity.amount).toBe(80000);
  });

  it('requires confirmation before applying the fixed publicity fee for promise execution', () => {
    const result = evaluateFiscalFees({ scenario: 'immovable_promise_execution', taxableBase: 8000000 });
    expect(result.registration.amount).toBe(200000);
    expect(result.publicity.status).toBe('needs-choice');
    expect(result.isComplete).toBe(false);
  });

  it('uses fixed 2,000 DZD publicity fee for promise execution without a separate proportional clause', () => {
    const result = evaluateFiscalFees({
      scenario: 'immovable_promise_execution',
      taxableBase: 8000000,
      hasAdditionalProportionalProvision: false,
    });
    expect(result.publicity.amount).toBe(2000);
    expect(result.isComplete).toBe(true);
  });

  it('keeps publicity manual when promise execution has an additional proportional clause', () => {
    const result = evaluateFiscalFees({
      scenario: 'immovable_promise_execution',
      taxableBase: 8000000,
      hasAdditionalProportionalProvision: true,
    });
    expect(result.publicity.status).toBe('manual');
  });

  it('uses fixed 5,000 DZD registration duty for cancellation before promise execution', () => {
    const result = evaluateFiscalFees({ scenario: 'immovable_promise_resiliation' });
    expect(result.registration.amount).toBe(5000);
    expect(result.publicity.status).toBe('manual');
  });

  it('calculates ordinary lease publicity on the cumulative outstanding rent value', () => {
    const result = evaluateFiscalFees({ scenario: 'immovable_lease', taxableBase: 12000000 });
    expect(result.publicity.amount).toBe(60000);
    expect(result.registration.status).toBe('manual');
  });

  it('applies the fixed 2,000 DZD long-term Ijara publicity duty', () => {
    const result = evaluateFiscalFees({
      scenario: 'immovable_lease',
      taxableBase: 12000000,
      leaseDurationYears: 12,
      ijaraMuntahiaBitamlik: true,
    });
    expect(result.publicity.amount).toBe(2000);
  });

  it('calculates partition publicity at 0.5 percent', () => {
    const result = evaluateFiscalFees({ scenario: 'immovable_partition', taxableBase: 7000000 });
    expect(result.publicity.amount).toBe(35000);
  });

  it('uses fixed 6,000 DZD publicity duty for mortgage inscription', () => {
    const result = evaluateFiscalFees({ scenario: 'mortgage_inscription' });
    expect(result.publicity.amount).toBe(6000);
  });

  it('does not calculate a percentage fee without a valid taxable base', () => {
    const result = evaluateFiscalFees({ scenario: 'immovable_sale' });
    expect(result.registration.status).toBe('needs-input');
    expect(result.publicity.status).toBe('needs-input');
    expect(result.isComplete).toBe(false);
  });

  it('does not calculate any automatic fees in manual mode', () => {
    const result = evaluateFiscalFees({ scenario: 'manual', taxableBase: 10000000 });
    expect(result.registration.status).toBe('manual');
    expect(result.publicity.status).toBe('manual');
  });
});
