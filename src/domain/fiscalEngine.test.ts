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
    expect(result.isComplete).toBe(true);
  });

  it('calculates 2.5 percent registration and 1 percent publicity for promise execution', () => {
    const result = evaluateFiscalFees({ scenario: 'immovable_promise_execution', taxableBase: 8000000 });
    expect(result.registration.amount).toBe(200000);
    expect(result.publicity.amount).toBe(80000);
    expect(result.isComplete).toBe(true);
  });

  it('uses fixed 5,000 DZD registration duty for cancellation before promise execution', () => {
    const result = evaluateFiscalFees({ scenario: 'immovable_promise_resiliation' });
    expect(result.registration.amount).toBe(5000);
    expect(result.publicity.status).toBe('manual');
    expect(result.isComplete).toBe(false);
  });

  it('calculates lease publicity on the assessed immovable-property base and leaves registration manual', () => {
    const result = evaluateFiscalFees({ scenario: 'immovable_lease', taxableBase: 12000000 });
    expect(result.publicity.amount).toBe(60000);
    expect(result.registration.status).toBe('manual');
    expect(result.isComplete).toBe(false);
  });

  it('does not invent a lease publicity base when no assessed base is supplied', () => {
    const result = evaluateFiscalFees({ scenario: 'immovable_lease' });
    expect(result.publicity.status).toBe('needs-input');
    expect(result.publicity.amount).toBeUndefined();
    expect(result.isComplete).toBe(false);
  });

  it('requires the lease duration when long-term Ijara is selected', () => {
    const result = evaluateFiscalFees({
      scenario: 'immovable_lease',
      taxableBase: 12000000,
      ijaraMuntahiaBitamlik: true,
    });
    expect(result.publicity.status).toBe('needs-input');
    expect(result.publicity.amount).toBeUndefined();
    expect(result.isComplete).toBe(false);
  });

  it('rejects a fractional Ijara duration instead of silently rounding it', () => {
    const result = evaluateFiscalFees({
      scenario: 'immovable_lease',
      taxableBase: 12000000,
      leaseDurationYears: 11.5,
      ijaraMuntahiaBitamlik: true,
    });
    expect(result.publicity.status).toBe('needs-input');
    expect(result.publicity.amount).toBeUndefined();
  });

  it('does not apply the fixed long-term Ijara fee for an 11-year term', () => {
    const result = evaluateFiscalFees({
      scenario: 'immovable_lease',
      taxableBase: 12000000,
      leaseDurationYears: 11,
      ijaraMuntahiaBitamlik: true,
    });
    expect(result.publicity.amount).toBe(60000);
  });

  it('applies the fixed 2,000 DZD Ijara publicity duty at exactly 12 years', () => {
    const result = evaluateFiscalFees({
      scenario: 'immovable_lease',
      taxableBase: 12000000,
      leaseDurationYears: 12,
      ijaraMuntahiaBitamlik: true,
    });
    expect(result.publicity.amount).toBe(2000);
  });

  it('rejects zero, negative, and non-finite Ijara durations instead of falling back to 0.5 percent', () => {
    for (const leaseDurationYears of [0, -1, Number.POSITIVE_INFINITY]) {
      const result = evaluateFiscalFees({
        scenario: 'immovable_lease',
        taxableBase: 12000000,
        leaseDurationYears,
        ijaraMuntahiaBitamlik: true,
      });
      expect(result.publicity.status).toBe('needs-input');
      expect(result.publicity.amount).toBeUndefined();
    }
  });

  it('calculates partition publicity at 0.5 percent', () => {
    const result = evaluateFiscalFees({ scenario: 'immovable_partition', taxableBase: 7000000 });
    expect(result.publicity.amount).toBe(35000);
    expect(result.isComplete).toBe(false);
  });

  it('uses fixed 6,000 DZD publicity duty for mortgage inscription but does not call it complete while registration is manual', () => {
    const result = evaluateFiscalFees({ scenario: 'mortgage_inscription' });
    expect(result.publicity.amount).toBe(6000);
    expect(result.registration.status).toBe('manual');
    expect(result.isComplete).toBe(false);
  });

  it('does not calculate a percentage fee without a valid taxable base', () => {
    const result = evaluateFiscalFees({ scenario: 'immovable_sale' });
    expect(result.registration.status).toBe('needs-input');
    expect(result.publicity.status).toBe('needs-input');
    expect(result.isComplete).toBe(false);
  });

  it('rejects an infinite taxable base', () => {
    const result = evaluateFiscalFees({ scenario: 'immovable_sale', taxableBase: Number.POSITIVE_INFINITY });
    expect(result.registration.status).toBe('needs-input');
    expect(result.publicity.status).toBe('needs-input');
    expect(result.isComplete).toBe(false);
  });

  it('does not mark manual fiscal lines complete until the caller supplies amounts', () => {
    const result = evaluateFiscalFees({ scenario: 'manual', taxableBase: 10000000 });
    expect(result.registration.status).toBe('manual');
    expect(result.publicity.status).toBe('manual');
    expect(result.isComplete).toBe(false);
  });
});
