import { describe, expect, it } from 'vitest';
import { evaluateTariff, findTariffVariant } from './tariffEngine';

describe('notarial tariff engine', () => {
  it('calculates a verified fixed fee for a minute', () => {
    const result = evaluateTariff(findTariffVariant('58')!, { documentForm: 'minute' });
    expect(result.status).toBe('ready');
    expect(result.amount).toBe(3000);
  });
  it('does not guess a missing document form', () => {
    const result = evaluateTariff(findTariffVariant('2A')!, {});
    expect(result.status).toBe('needs-input');
    expect(result.missingInputs).toContain('documentForm');
  });
  it('calculates the explicit marriage minimum', () => {
    const result = evaluateTariff(findTariffVariant('24')!, { actValue: 50000, registrationRightsValue: 50000 });
    expect(result.status).toBe('ready');
    expect(result.amount).toBe(1000);
  });
  it('requires an explicit bracket method for ambiguous sale tariffs', () => {
    const result = evaluateTariff(findTariffVariant('76A')!, { actValue: 1500000 });
    expect(result.status).toBe('needs-choice');
  });
  it('calculates the cumulative sale scenario transparently', () => {
    const result = evaluateTariff(findTariffVariant('76A')!, { actValue: 1500000, bracketMode: 'cumulative', documentForm: 'minute' });
    expect(result.status).toBe('ready');
    expect(result.amount).toBe(30000);
    expect(result.methodUsed).toBe('cumulative');
  });
  it('counts a partial hour as a full unit for item 75', () => {
    const result = evaluateTariff(findTariffVariant('75')!, { durationMinutes: 61 });
    expect(result.status).toBe('ready');
    expect(result.amount).toBe(6000);
  });
  it('does not silently choose an ambiguous proportional minimum', () => {
    const result = evaluateTariff(findTariffVariant('76A')!, { actValue: 100000, bracketMode: 'cumulative', documentForm: 'minute' });
    expect(result.status).toBe('needs-choice');
  });
});
