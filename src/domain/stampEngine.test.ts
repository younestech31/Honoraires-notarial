import { describe, expect, it } from 'vitest';
import { calculateProportionalReceiptStamp, calculateVolumetricStamp, calculateNotarialRegisterStamp, evaluateStamp } from './stampEngine';

describe('Algerian stamp-duty calculator', () => {
  it('calculates 80 DZD for each register-paper sheet', () => {
    const result = calculateVolumetricStamp({ scenario: 'official_document', paper: 'register', sheetCount: 4 });
    expect(result.status).toBe('calculated');
    expect(result.amount).toBe(320);
  });

  it('calculates 60 DZD for each normal-paper sheet', () => {
    const result = calculateVolumetricStamp({ scenario: 'official_document', paper: 'normal', sheetCount: 3 });
    expect(result.amount).toBe(180);
  });

  it('applies the eligible one-sided manuscript reduction but respects the 30 DZD per-sheet minimum', () => {
    const register = calculateVolumetricStamp({
      scenario: 'official_document',
      paper: 'register',
      sheetCount: 4,
      qualifyingSingleSidedReduction: true,
    });
    const halfSheet = calculateVolumetricStamp({
      scenario: 'official_document',
      paper: 'half_normal',
      sheetCount: 4,
      qualifyingSingleSidedReduction: true,
    });
    expect(register.amount).toBe(160);
    expect(halfSheet.amount).toBe(120);
  });

  it('does not apply the one-sided reduction to a single sheet', () => {
    const result = calculateVolumetricStamp({
      scenario: 'official_document',
      paper: 'normal',
      sheetCount: 1,
      qualifyingSingleSidedReduction: true,
    });
    expect(result.amount).toBe(60);
  });

  it('accepts zero volumetric sheets when there are no chargeable copies or extracts', () => {
    const result = calculateVolumetricStamp({ scenario: 'official_document', sheetCount: 0 });
    expect(result.status).toBe('not-applicable');
    expect(result.amount).toBe(0);
  });

  it('requires a whole non-negative number of sheets', () => {
    for (const sheetCount of [undefined, -1, 1.5, Number.POSITIVE_INFINITY]) {
      const result = calculateVolumetricStamp({ scenario: 'official_document', paper: 'normal', sheetCount });
      expect(result.status).toBe('needs-input');
      expect(result.amount).toBeUndefined();
    }
  });

  it('does not charge the proportional receipt stamp up to 300 DZD', () => {
    expect(calculateProportionalReceiptStamp(300).amount).toBe(0);
    expect(calculateProportionalReceiptStamp(301).amount).toBe(5);
  });

  it('applies the proportional receipt stamp by each 100 DZD tranche or part', () => {
    expect(calculateProportionalReceiptStamp(30000).amount).toBe(300);
    expect(calculateProportionalReceiptStamp(30001).amount).toBe(451.5);
    expect(calculateProportionalReceiptStamp(100000).amount).toBe(1500);
    expect(calculateProportionalReceiptStamp(100001).amount).toBe(2002);
  });

  it('matches the DGI circular examples for 35,000 DZD and 350,000 DZD', () => {
    expect(calculateProportionalReceiptStamp(35000).amount).toBe(525);
    expect(calculateProportionalReceiptStamp(350000).amount).toBe(7000);
  });

  it('applies the five-dinar minimum to a qualifying proportional receipt', () => {
    expect(calculateProportionalReceiptStamp(301).amount).toBe(5);
    expect(calculateProportionalReceiptStamp(500).amount).toBe(5);
  });

  it('requires a base amount for a proportional receipt', () => {
    expect(calculateProportionalReceiptStamp(undefined).status).toBe('needs-input');
  });

  it('applies the 50 DZD uniform stamp only when the user chooses a qualifying pure receipt', () => {
    const result = evaluateStamp({ scenario: 'receipt_fixed' });
    expect(result.status).toBe('calculated');
    expect(result.amount).toBe(50);
  });

  it('calculates the fixed 30 DZD special-register stamp for a notarial act subject to registration', () => {
    const result = calculateNotarialRegisterStamp(true);
    expect(result.status).toBe('calculated');
    expect(result.amount).toBe(30);
  });

  it('does not apply the special-register stamp when the notarial act is exempt from registration', () => {
    const result = calculateNotarialRegisterStamp(false);
    expect(result.status).toBe('not-applicable');
    expect(result.amount).toBe(0);
  });

  it('requires confirmation of the mandatory reference information before exempting a cheque or bank transfer', () => {
    const missing = evaluateStamp({ scenario: 'cheque_or_bank_transfer' });
    const confirmed = evaluateStamp({
      scenario: 'cheque_or_bank_transfer',
      chequeOrTransferConditionsMet: true,
    });
    expect(missing.status).toBe('needs-input');
    expect(missing.amount).toBeUndefined();
    expect(confirmed.status).toBe('not-applicable');
    expect(confirmed.amount).toBe(0);
  });

  it('recognizes the exemption for cash deposits made at a bank', () => {
    const result = evaluateStamp({ scenario: 'bank_cash_deposit' });
    expect(result.status).toBe('not-applicable');
    expect(result.amount).toBe(0);
  });

  it('recognizes public-accountant receipt exemptions', () => {
    const result = evaluateStamp({ scenario: 'public_accountant_receipt' });
    expect(result.status).toBe('not-applicable');
    expect(result.amount).toBe(0);
  });

  it('recognizes the electronic-payment receipt exemption from Article 100-I', () => {
    const result = evaluateStamp({ scenario: 'electronic_receipt' });
    expect(result.status).toBe('not-applicable');
    expect(result.amount).toBe(0);
  });

  it('keeps manual stamp values manual and supports explicit not-applicable selection', () => {
    expect(evaluateStamp({ scenario: 'manual' }).status).toBe('manual');
    expect(evaluateStamp({ scenario: 'not_applicable' }).amount).toBe(0);
  });
});
