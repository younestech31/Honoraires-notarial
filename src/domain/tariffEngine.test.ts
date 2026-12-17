import { describe, expect, it } from 'vitest';
import { evaluateTariff, findTariffVariant, requiredUiInputs, tariffItems, tariffVariants } from './tariffEngine';

describe('notarial tariff engine', () => {
  it('calculates a verified fixed fee for a minute', () => {
    const result = evaluateTariff(findTariffVariant('58')!, { documentForm: 'minute' });
    expect(result.status).toBe('ready');
    expect(result.amount).toBe(3000);
  });
  it('does not ask for document form when both tariff amounts are identical', () => {
    const variant = findTariffVariant('2A')!;
    const result = evaluateTariff(variant, {});
    expect(result.status).toBe('ready');
    expect(result.amount).toBe(3000);
    expect(requiredUiInputs(variant)).not.toContain('documentForm');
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
    const result = evaluateTariff(findTariffVariant('76A')!, { actValue: 1500000, bracketMode: 'cumulative' });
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
    const result = evaluateTariff(findTariffVariant('76A')!, { actValue: 100000, bracketMode: 'cumulative' });
    expect(result.status).toBe('needs-choice');
  });
  it('calculates the exact decimal 0.375 percent rate in item 66B', () => {
    const result = evaluateTariff(findTariffVariant('66B')!, {
      actValue: 1500000,
      bracketMode: 'whole_by_range',
    });
    expect(result.status).toBe('ready');
    expect(result.amount).toBe(5625);
  });

  it('calculates the cumulative decimal rate in item 66B', () => {
    const result = evaluateTariff(findTariffVariant('66B')!, {
      actValue: 1500000,
      bracketMode: 'cumulative',
    });
    expect(result.status).toBe('ready');
    expect(result.amount).toBe(7500);
  });

  it('applies an equal proportional minimum without asking for an unnecessary choice', () => {
    const result = evaluateTariff(findTariffVariant('66B')!, {
      actValue: 750000,
      bracketMode: 'whole_by_range',
    });
    expect(result.status).toBe('ready');
    expect(result.amount).toBe(3750);
  });

  it('blocks a bracket with no exact numeric rate instead of returning an invalid amount', () => {
    const original = findTariffVariant('66B')!;
    const broken = {
      ...original,
      calc: {
        ...original.calc,
        brackets: [{ from: 1, to: null, rateBp: null, rateText_ar: '0.375 %' }],
      },
    };
    const result = evaluateTariff(broken, { actValue: 1500000, bracketMode: 'whole_by_range' });
    expect(result.status).toBe('not-computable');
    expect(result.amount).toBeUndefined();
  });

  it('validates all official tariff entries and their bracket rates', () => {
    expect(tariffItems).toHaveLength(79);
    expect(tariffVariants).toHaveLength(92);
    expect(new Set(tariffVariants.map((variant) => variant.id)).size).toBe(92);
    for (const variant of tariffVariants) {
      if (variant.calc.kind !== 'brackets') continue;
      for (const bracket of variant.calc.brackets ?? []) {
        expect(
          (typeof bracket.rateBp === 'number' && Number.isFinite(bracket.rateBp))
          || (typeof bracket.ratePercent === 'number' && Number.isFinite(bracket.ratePercent))
        ).toBe(true);
      }
    }
  });

  it('explains non-computable inheritance calculations without asking for hidden inputs', () => {
    const result = evaluateTariff(findTariffVariant('61')!, {});
    expect(result.status).toBe('not-computable');
    expect(result.warning).toBeTruthy();
    expect(result.amount).toBeUndefined();
  });

  it('does not request an amount before blocking an unsupported composite tariff', () => {
    const result = evaluateTariff(findTariffVariant('65')!, {});
    expect(result.status).toBe('not-computable');
    expect(result.amount).toBeUndefined();
  });

});
