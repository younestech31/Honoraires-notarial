import { describe, expect, it } from 'vitest';
import { evaluateTariff, findTariffVariant, requiredUiInputs, tariffItems, tariffVariants, tariffMinimumRuleApplication } from './tariffEngine';

describe('notarial tariff engine', () => {
  it('calculates a verified fixed fee for a minute', () => {
    const result = evaluateTariff(findTariffVariant('58')!, { documentForm: 'minute' });
    expect(result.status).toBe('ready');
    expect(result.amount).toBe(3000);
  });

  it('does not ask for document form when both fixed tariff amounts are identical', () => {
    const variant = findTariffVariant('2A')!;
    const result = evaluateTariff(variant, {});
    expect(result.status).toBe('ready');
    expect(result.amount).toBe(3000);
    expect(requiredUiInputs(variant)).not.toContain('documentForm');
  });

  it('applies the explicit 1,000 DZD marriage minimum', () => {
    const result = evaluateTariff(findTariffVariant('24')!, { actValue: 50000, registrationRightsValue: 50000 });
    expect(result.status).toBe('ready');
    expect(result.amount).toBe(1000);
  });

  it('does not invent a generic minimum for a special percentage tariff', () => {
    const variant = findTariffVariant('76A')!;
    const result = evaluateTariff(variant, {
      actValue: 100000,
      registrationRightsValue: 100000,
      bracketMode: 'cumulative',
    });
    expect(result.status).toBe('ready');
    expect(result.amount).toBe(3000);
    expect(result.lines.some((line) => line.label.includes('الحد الأدنى'))).toBe(false);
    expect(requiredUiInputs(variant)).not.toContain('documentForm');
  });

  it('does not invent a generic minimum for the 0.75 percent first lease tranche', () => {
    const result = evaluateTariff(findTariffVariant('66B')!, {
      actValue: 1000,
      bracketMode: 'whole_by_range',
    });
    expect(result.status).toBe('ready');
    expect(result.amount).toBe(7.5);
  });

  it('requires an explicit bracket method when the source does not resolve the interpretation', () => {
    const result = evaluateTariff(findTariffVariant('76A')!, { actValue: 1500000 });
    expect(result.status).toBe('needs-choice');
    expect(result.choices?.map((choice) => choice.id)).toEqual(['cumulative', 'whole_by_range']);
  });

  it('calculates the cumulative sale tranches at their exact boundaries', () => {
    const calculate = (actValue: number) => evaluateTariff(findTariffVariant('76A')!, {
      actValue,
      bracketMode: 'cumulative',
    });
    expect(calculate(500000).amount).toBe(15000);
    expect(calculate(500001).amount).toBe(15000.02);
    expect(calculate(1000000).amount).toBe(25000);
    expect(calculate(1000001).amount).toBe(25000.01);
  });

  it('calculates a whole-by-range rate on the full value without silently switching methods', () => {
    const result = evaluateTariff(findTariffVariant('76A')!, {
      actValue: 500001,
      bracketMode: 'whole_by_range',
    });
    expect(result.status).toBe('ready');
    expect(result.amount).toBe(10000.02);
    expect(result.methodUsed).toBe('whole_by_range');
    expect(result.warning).toContain('مشروط');
  });

  it('does not ask for a tranche method when every tranche has the same rate', () => {
    const result = evaluateTariff(findTariffVariant('49B')!, {
      actValue: 700000,
      bracketMode: undefined,
    });
    expect(result.status).toBe('ready');
    expect(result.amount).toBe(3500);
    expect(result.choices).toBeUndefined();
  });

  it('uses the higher registration base under Article 2', () => {
    const result = evaluateTariff(findTariffVariant('76A')!, {
      actValue: 400000,
      registrationRightsValue: 600000,
      bracketMode: 'cumulative',
    });
    expect(result.status).toBe('ready');
    expect(result.amount).toBe(17000);
    expect(result.lines[0].detail).toContain('600');
  });

  it('counts each three-hour document-inspection period as 1,800 DZD', () => {
    const onePeriod = evaluateTariff(findTariffVariant('22')!, { unitCount: 1 });
    const twoPeriods = evaluateTariff(findTariffVariant('22')!, { unitCount: 2 });
    expect(onePeriod.amount).toBe(1800);
    expect(twoPeriods.amount).toBe(3600);
  });

  it('counts the first work hour in full and later partial hours as full units', () => {
    const calculate = (durationMinutes: number) => evaluateTariff(findTariffVariant('75')!, { durationMinutes });
    expect(calculate(1).amount).toBe(3000);
    expect(calculate(60).amount).toBe(3000);
    expect(calculate(61).amount).toBe(6000);
    expect(calculate(120).amount).toBe(6000);
    expect(calculate(121).amount).toBe(9000);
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

  it('blocks a bracket with no exact numeric rate', () => {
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

  it('blocks a bracket table containing a gap', () => {
    const original = findTariffVariant('76A')!;
    const broken = {
      ...original,
      calc: {
        ...original.calc,
        brackets: [
          { from: 1, to: 500000, rateBp: 300 },
          { from: 500002, to: null, rateBp: 200 },
        ],
      },
    };
    const result = evaluateTariff(broken, { actValue: 600000, bracketMode: 'cumulative' });
    expect(result.status).toBe('not-computable');
    expect(result.warning).toContain('فجوة');
  });

  it('blocks a bracket table whose final range does not cover higher values', () => {
    const original = findTariffVariant('76A')!;
    const broken = {
      ...original,
      calc: {
        ...original.calc,
        brackets: [
          { from: 1, to: 500000, rateBp: 300 },
          { from: 500001, to: 1000000, rateBp: 200 },
        ],
      },
    };
    const result = evaluateTariff(broken, { actValue: 1500000, bracketMode: 'cumulative' });
    expect(result.status).toBe('not-computable');
    expect(result.warning).toContain('لا تغطي');
  });

  it('blocks conflicting decimal-percent and basis-point values for the same tranche', () => {
    const original = findTariffVariant('66B')!;
    const broken = {
      ...original,
      calc: {
        ...original.calc,
        brackets: [
          { from: 1, to: null, rateBp: 50, ratePercent: 0.375 },
        ],
      },
    };
    const result = evaluateTariff(broken, { actValue: 1500000, bracketMode: 'whole_by_range' });
    expect(result.status).toBe('not-computable');
    expect(result.amount).toBeUndefined();
  });

  it('rejects unsafe, fractional, and non-finite money inputs', () => {
    const variant = findTariffVariant('76A')!;
    for (const actValue of [100.5, Number.POSITIVE_INFINITY, Number.NaN, Number.MAX_SAFE_INTEGER + 1]) {
      const result = evaluateTariff(variant, { actValue, bracketMode: 'cumulative' });
      expect(result.status).toBe('not-computable');
      expect(result.amount).toBeUndefined();
    }
  });

  it('blocks unsupported inheritance calculations rather than returning a guessed amount', () => {
    const result = evaluateTariff(findTariffVariant('61')!, {});
    expect(result.status).toBe('not-computable');
    expect(result.warning).toBeTruthy();
    expect(result.amount).toBeUndefined();
  });

  it('does not calculate an unsupported composite tariff', () => {
    const result = evaluateTariff(findTariffVariant('65')!, {});
    expect(result.status).toBe('not-computable');
    expect(result.amount).toBeUndefined();
  });

  it('uses the statutory exception for the 79 special tariff entries instead of applying a generic minimum', () => {
    expect(tariffMinimumRuleApplication).toBe('not_applied_to_annex_special_tariffs_1_to_79');
    for (const variant of tariffVariants) {
      expect(JSON.stringify(variant.minimum ?? {})).not.toContain('policy');
    }
  });

  it('does not choose a tranche method when the tranche rates are identical', () => {
    const result = evaluateTariff(findTariffVariant('49B')!, {
      actValue: 700000,
    });
    expect(result.status).toBe('ready');
    expect(result.amount).toBe(3500);
    expect(result.methodUsed).toBe('whole_by_range');
  });

  it('validates all tariff entries, explicit minima, and numeric tranche rates', () => {
    expect(tariffItems).toHaveLength(79);
    expect(tariffVariants).toHaveLength(92);
    expect(new Set(tariffVariants.map((variant) => variant.id)).size).toBe(92);

    for (const variant of tariffVariants) {
      expect(JSON.stringify(variant.minimum ?? {})).not.toContain('policy');
      if (variant.calc.kind !== 'brackets') continue;
      for (const bracket of variant.calc.brackets ?? []) {
        expect(
          (typeof bracket.rateBp === 'number' && Number.isFinite(bracket.rateBp))
          || (typeof bracket.ratePercent === 'number' && Number.isFinite(bracket.ratePercent))
        ).toBe(true);
      }
    }

    expect(findTariffVariant('24')?.minimum?.amount).toBe(1000);
    expect(findTariffVariant('75')?.minimum?.amount).toBe(3000);
  });
});
