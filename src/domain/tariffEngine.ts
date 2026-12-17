import tariffSource from '../../honoraires_notaire_08-243.json';

export type DocumentForm = 'brevet' | 'minute';
export type BracketMode = 'cumulative' | 'whole_by_range';
export type MinimumMode = 'perceived_slice' | 'full_first_bracket';

type Bracket = {
  from: number;
  to: number | null;
  fromInclusive?: boolean | null;
  toInclusive?: boolean | null;
  rateBp?: number | null;
  ratePercent?: number | null;
  rateText_ar?: string;
};

type Calc = {
  kind: string;
  amount?: number;
  byForm?: Partial<Record<DocumentForm, number>>;
  mode?: BracketMode | null;
  base?: string;
  brackets?: Bracket[];
  unitSize?: number;
  amountPerUnit?: number;
  partialUnit?: 'count_as_full' | null;
  parts?: Calc[];
  to?: string;
  factor?: { num: number; den: number };
  description_ar?: string;
};

export type TariffVariant = {
  id: string;
  label_ar: string;
  requiredInputs: string[];
  appliesWhen?: { all?: { field: string; op: string; value: unknown }[] };
  calc: Calc;
  minimum?: { amount?: number; policy?: string } | null;
  maximum?: { amount?: number } | null;
  note_ar?: string | null;
  source?: { rawText_ar?: string };
  verification?: { status?: string; issues?: string[] };
};

export type TariffItem = {
  key: string;
  number: number;
  code: string;
  label_ar: string;
  variants: TariffVariant[];
};

export const tariffItems = (tariffSource as unknown as { items: TariffItem[] }).items;

const CONDITION_LABELS: Record<string, Record<string, string>> = {
  documentForm: { brevet: 'العقد المحرر بدون نسخة', minute: 'أصل العقد' },
  employmentScenario: { placement_taxed: 'بعد توظيف المال في الدراسة', otherwise: 'في الحالة الأخرى' },
  leaseMethod: { agreement_fixed_term: 'إيجار بالتراضي لمدة معينة', auction: 'إيجار بالمزاد العلني' },
  leaseAssignmentMethod: { agreement_fixed_term: 'تنازل عن إيجار بالتراضي لمدة معينة', auction: 'تنازل عن إيجار بالمزاد العلني' },
  licitationMethod: { agreement: 'بيع مشترك بالتراضي', voluntary_auction: 'بيع مشترك بالمزاد الإرادي' },
  subdivisionMethod: { lottery_or_amicable: 'تجزئة بالقرعة أو بالتراضي', without_lottery: 'تجزئة دون قرعة' },
  mortgageReleaseMode: { debt_reduced: 'تخفيض الدين', secured_property_reduced: 'تخفيض العقار المرهون' },
  boundaryActType: { cession: 'تنازل', convention: 'اتفاق' },
  priorTutelleSettlement: { false: 'دون تصفية مسبقة في حساب الوصاية', true: 'مع وجود تصفية مسبقة في حساب الوصاية' },
  companyActType: {
    constitution_capital_increase_merger: 'تأسيس أو زيادة رأس مال أو ضم شركة',
    extension_transformation: 'تمديد أو تغيير شركة',
    asset_transfer: 'تحويل أصول شركة',
    dissolution_or_unlisted: 'حل الشركة أو عقد غير مذكور',
  },
  testamentStage: { drafting: 'تحرير الوصية', execution: 'تنفيذ الوصية' },
  onlyCommissionedOperation: { true: 'إذا كانت العملية الوحيدة المكلف بها الموثق', false: 'إذا لم تكن العملية الوحيدة المكلف بها الموثق' },
  resiliationType: { sale: 'فسخ بيع', lease: 'فسخ إيجار' },
  saleMethod: { agreement: 'بيع بالتراضي', auction: 'بيع بالمزاد العلني' },
};

function describeConditions(variant: TariffVariant): string[] {
  return (variant.appliesWhen?.all ?? []).map((condition) => {
    if (condition.field === 'onlyCommissionedOperation' && condition.value === true) {
      return 'القرعة هي العملية الوحيدة المسندة للموثق';
    }
    const label = CONDITION_LABELS[condition.field]?.[String(condition.value)];
    return label ?? '';
  }).filter(Boolean);
}

export const tariffVariants = tariffItems.flatMap((item) =>
  item.variants.map((variant) => {
    const baseLabel = item.variants.length > 1 ? variant.label_ar : item.label_ar;
    const conditions = describeConditions(variant);
    const branchPrefix = conditions.length ? ` — ${conditions.join('، ')} —` : ' —';
    return {
      ...variant,
      itemNumber: item.number,
      itemCode: item.code,
      itemLabel: item.label_ar,
      displayLabel: `البند ${item.number}${branchPrefix} ${baseLabel}`,
    };
  })
);

function fixedAmountWithoutDocumentForm(calc: Calc): number | undefined {
  if (calc.kind !== 'fixed') return undefined;
  if (calc.amount !== undefined) return calc.amount;
  const brevet = calc.byForm?.brevet;
  const minute = calc.byForm?.minute;
  if (typeof brevet === 'number' && typeof minute === 'number' && brevet === minute) {
    return brevet;
  }
  return undefined;
}

export type EvaluationInput = {
  actValue?: number;
  registrationRightsValue?: number;
  documentForm?: DocumentForm;
  unitCount?: number;
  durationMinutes?: number;
  bracketMode?: BracketMode;
  minimumMode?: MinimumMode;
};

export type CalculationLine = {
  label: string;
  detail: string;
  amount?: number;
};

export type EvaluationResult = {
  status: 'ready' | 'needs-input' | 'needs-choice' | 'not-computable';
  amount?: number;
  lines: CalculationLine[];
  missingInputs?: string[];
  choices?: Array<{ id: string; label: string; amount?: number }>;
  warning?: string;
  methodUsed?: BracketMode;
};

const CONDITIONS_ALREADY_SELECTED = (variant: TariffVariant) =>
  new Set((variant.appliesWhen?.all ?? []).filter((condition) => condition.op === 'eq').map((condition) => condition.field));

function roundDisplay(value: number): number {
  return Number(value.toFixed(4));
}

function bracketContains(bracket: Bracket, value: number): boolean {
  const lowerOk = bracket.fromInclusive === false ? value > bracket.from : value >= bracket.from;
  const upperOk = bracket.to === null || (bracket.toInclusive === false ? value < bracket.to : value <= bracket.to);
  return lowerOk && upperOk;
}

function bracketRatePercent(bracket: Bracket): number | undefined {
  if (typeof bracket.ratePercent === 'number' && Number.isFinite(bracket.ratePercent) && bracket.ratePercent >= 0) {
    return bracket.ratePercent;
  }
  if (typeof bracket.rateBp === 'number' && Number.isFinite(bracket.rateBp) && bracket.rateBp >= 0) {
    return bracket.rateBp / 100;
  }
  return undefined;
}

function calcBrackets(
  calc: Calc,
  base: number,
  mode: BracketMode,
): { amount: number; lines: CalculationLine[] } | null {
  const brackets = calc.brackets ?? [];
  if (brackets.length === 0 || base <= 0) return null;
  let total = 0;
  const lines: CalculationLine[] = [];

  if (mode === 'whole_by_range') {
    const bracket = brackets.find((entry) => bracketContains(entry, base));
    if (!bracket) return null;
    const ratePercent = bracketRatePercent(bracket);
    if (ratePercent === undefined) return null;
    total = (base * ratePercent) / 100;
    lines.push({
      label: bracket.rateText_ar ?? `نسبة ${ratePercent}%`,
      detail: `تطبيق النسبة على كامل الوعاء ${base.toLocaleString('fr-FR')} دج وفق هذا الاختيار.`,
      amount: roundDisplay(total),
    });
    return { amount: roundDisplay(total), lines };
  }

  for (const bracket of brackets) {
    const effectiveLower = Math.max(1, bracket.from);
    const effectiveUpper = Math.min(base, bracket.to ?? base);
    if (effectiveUpper < effectiveLower) continue;
    const lowerInclusive = bracket.fromInclusive === false ? effectiveLower + 1 : effectiveLower;
    const portion = Math.max(0, effectiveUpper - lowerInclusive + 1);
    if (portion === 0) continue;
    const ratePercent = bracketRatePercent(bracket);
    if (ratePercent === undefined) return null;
    const part = (portion * ratePercent) / 100;
    total += part;
    lines.push({
      label: bracket.rateText_ar ?? `نسبة ${ratePercent}%`,
      detail: `الجزء المحتسب ${portion.toLocaleString('fr-FR')} دج × ${ratePercent}%.`,
      amount: roundDisplay(part),
    });
  }
  return { amount: roundDisplay(total), lines };
}

function evaluateVariantCore(
  variant: TariffVariant,
  input: EvaluationInput,
  stack: Set<string>,
): EvaluationResult {
  if (stack.has(variant.id)) {
    return { status: 'not-computable', lines: [], warning: 'اكتُشف مرجع دائري في قاعدة التعريفة.' };
  }

  const calc = variant.calc;
  const documentFormIndependentAmount = fixedAmountWithoutDocumentForm(calc);
  if (calc.kind === 'not_computable') {
    return {
      status: 'not-computable',
      lines: [],
      warning: calc.description_ar ?? 'هذا البند يحتاج إلى حسم طريقة الحساب قبل تفعيله.',
    };
  }
  if (calc.kind === 'sum') {
    return {
      status: 'not-computable',
      lines: [],
      warning: 'هذا بند مركّب؛ لم تُعتمد جميع مكوناته وقواعد جمعها بعد، لذلك لن نعرض مبلغاً تقديرياً.',
    };
  }

  const conditionFields = CONDITIONS_ALREADY_SELECTED(variant);
  const missing: string[] = [];
  for (const field of variant.requiredInputs) {
    if (
      conditionFields.has(field)
      || field === 'registrationRightsValue'
      || (field === 'documentForm' && documentFormIndependentAmount !== undefined)
    ) continue;
    const value = input[field as keyof EvaluationInput];
    if (value === undefined || value === null) missing.push(field);
  }
  if (missing.length) {
    return { status: 'needs-input', lines: [], missingInputs: missing };
  }

  if (calc.kind === 'fixed') {
    const form = input.documentForm;
    const amount = calc.amount
      ?? (form ? calc.byForm?.[form] : undefined)
      ?? fixedAmountWithoutDocumentForm(calc);
    if (amount === undefined) return { status: 'needs-input', lines: [], missingInputs: ['documentForm'] };
    return {
      status: 'ready',
      amount,
      lines: [{ label: 'الرسم الثابت', detail: `المبلغ الثابت المنصوص عليه في التعريفة: ${amount.toLocaleString('fr-FR')} دج.`, amount }],
    };
  }

  if (calc.kind === 'per_unit') {
    const rawBase = calc.base === 'durationMinutes' ? input.durationMinutes : input.unitCount;
    if (rawBase === undefined || rawBase <= 0) {
      return { status: 'needs-input', lines: [], missingInputs: [calc.base ?? 'unitCount'] };
    }
    const unitSize = calc.unitSize ?? 1;
    const quotient = rawBase / unitSize;
    if (!Number.isInteger(quotient) && calc.partialUnit === null) {
      return { status: 'not-computable', lines: [], warning: 'التعريفة لا تحدد مبلغ الجزء من وحدة العمل؛ لا يمكن استنتاجه.' };
    }
    const units = calc.partialUnit === 'count_as_full' ? Math.ceil(quotient) : quotient;
    const amount = units * (calc.amountPerUnit ?? 0);
    const minimum = variant.minimum?.amount ?? 0;
    const finalAmount = Math.max(amount, minimum);
    return {
      status: 'ready',
      amount: roundDisplay(finalAmount),
      lines: [
        { label: 'وحدات العمل', detail: `${units} وحدة × ${(calc.amountPerUnit ?? 0).toLocaleString('fr-FR')} دج.`, amount: roundDisplay(amount) },
        ...(minimum > amount ? [{ label: 'الحد الأدنى', detail: `تطبيق الحد الأدنى الصريح ${minimum.toLocaleString('fr-FR')} دج.`, amount: minimum }] : []),
      ],
    };
  }

  if (calc.kind === 'brackets') {
    const actValue = input.actValue ?? 0;
    const registrationValue = input.registrationRightsValue ?? actValue;
    const base = calc.base === 'baseValue' ? Math.max(actValue, registrationValue) : actValue;
    if (base <= 0) return { status: 'needs-input', lines: [], missingInputs: ['actValue'] };

    const unsupportedRate = (calc.brackets ?? []).some((bracket) => bracketRatePercent(bracket) === undefined);
    if (unsupportedRate) {
      return {
        status: 'not-computable',
        lines: [],
        warning: 'يتضمن هذا البند نسبة لم يتم تمثيلها رقمياً بدقة في ملف التعريفة؛ تم إيقاف الحساب بدلاً من تقريبها.',
      };
    }
    const mode = calc.mode ?? input.bracketMode;
    if (!mode) {
      return {
        status: 'needs-choice',
        lines: [],
        choices: [
          { id: 'cumulative', label: 'احتساب تراكمي' },
          { id: 'whole_by_range', label: 'نسبة الشريحة على كامل القيمة' },
        ],
        warning: 'النص المنقول لا يحسم صراحةً طريقة تطبيق الشرائح. اختر طريقة الحساب المعتمدة لديك؛ لن تُختار تلقائياً.',
      };
    }
    const calculated = calcBrackets(calc, base, mode);
    if (!calculated) return { status: 'not-computable', lines: [], warning: 'تعذر تحديد الشريحة المناسبة لهذا المبلغ.' };

    let amount = calculated.amount;
    const lines = [...calculated.lines];
    const minimum = variant.minimum;
    if (minimum?.amount !== undefined && amount < minimum.amount) {
      amount = minimum.amount;
      lines.push({ label: 'الحد الأدنى الصريح', detail: 'تم تطبيق الحد الأدنى المحدد صراحةً لهذا البند.', amount });
    } else if (minimum?.policy === 'proportionalMinimum') {
      const first = calc.brackets?.[0];
      if (first) {
        const perceived = Math.max(0, Math.min(base, first.to ?? base) - first.from + 1);
        const fullBracket = first.to === null ? base : first.to - first.from + 1;
        const firstRatePercent = bracketRatePercent(first);
        if (firstRatePercent === undefined) {
          return { status: 'not-computable', lines: [], warning: 'نسبة الشريحة الأولى غير قابلة للتحويل إلى قيمة رقمية موثوقة.' };
        }
        const perceivedMin = perceived * firstRatePercent / 100;
        const fullMin = fullBracket * firstRatePercent / 100;
        const chosen = input.minimumMode === 'perceived_slice' ? perceivedMin : input.minimumMode === 'full_first_bracket' ? fullMin : undefined;
        const minimumValuesEqual = Math.abs(perceivedMin - fullMin) <= 0.000001;
        if (chosen === undefined && amount < Math.max(perceivedMin, fullMin) && !minimumValuesEqual) {
          return {
            status: 'needs-choice',
            amount,
            lines,
            choices: [
              { id: 'perceived_slice', label: `الجزء الواقع في الشريحة الأولى — حد أدنى ${roundDisplay(perceivedMin).toLocaleString('fr-FR')} دج`, amount: roundDisplay(perceivedMin) },
              { id: 'full_first_bracket', label: `الشريحة الأولى كاملة — حد أدنى ${roundDisplay(fullMin).toLocaleString('fr-FR')} دج`, amount: roundDisplay(fullMin) },
            ],
            warning: 'صياغة الحد الأدنى النسبي تحتمل طريقتين في ملف المصدر. يجب تحديد الأساس قبل اعتماد الناتج.',
            methodUsed: mode,
          };
        }
        const effectiveMinimum = chosen ?? (minimumValuesEqual ? perceivedMin : undefined);
        if (effectiveMinimum !== undefined && effectiveMinimum > amount) {
          amount = effectiveMinimum;
          lines.push({
            label: 'الحد الأدنى النسبي',
            detail: chosen !== undefined
              ? 'طُبق خيار الحد الأدنى الذي حددته.'
              : 'تساوى الاحتمالان في هذه الحالة، فتم تطبيق المبلغ المشترك.',
            amount: roundDisplay(effectiveMinimum),
          });
        }
      }
    }
    const actDetail = registrationValue > actValue
      ? `وعاء الحساب هو قيمة التسجيل الأعلى: ${base.toLocaleString('fr-FR')} دج (المادة 2).`
      : `وعاء الحساب هو قيمة العقد: ${base.toLocaleString('fr-FR')} دج.`;
    lines.unshift({ label: 'وعاء الأتعاب', detail: actDetail, amount: base });
    return {
      status: 'ready',
      amount: roundDisplay(amount),
      lines,
      methodUsed: mode,
      warning: variant.verification?.status === 'ambiguous'
        ? 'الناتج مشروط بطريقة الحساب التي اخترتها، لأن ملف التعريفة يصنف هذه الحالة ملتبسة. تحقق من الممارسة المعتمدة قبل الاعتماد.'
        : undefined,
    };
  }

  if (calc.kind === 'reference') {
    const referenced = tariffVariants.find((candidate) => candidate.id === calc.to);
    if (!referenced) return { status: 'not-computable', lines: [], warning: 'مرجع هذا البند غير موجود في ملف التعريفة.' };
    const nextStack = new Set(stack);
    nextStack.add(variant.id);
    const referencedResult = evaluateVariantCore(referenced, input, nextStack);
    return {
      ...referencedResult,
      lines: [{ label: 'إحالة التعريفة', detail: `يُحسب هذا البند بالرجوع إلى البند ${calc.to}.` }, ...referencedResult.lines],
    };
  }


  return { status: 'not-computable', lines: [], warning: 'لم يتم اعتماد قاعدة حساب آلية لهذا البند بعد. لن نخمن مبلغاً.' };
}

export function evaluateTariff(variant: TariffVariant, input: EvaluationInput): EvaluationResult {
  return evaluateVariantCore(variant, input, new Set());
}

export function requiredUiInputs(variant: TariffVariant): string[] {
  const conditions = CONDITIONS_ALREADY_SELECTED(variant);
  const documentFormIndependentAmount = fixedAmountWithoutDocumentForm(variant.calc);
  return variant.requiredInputs.filter((field) =>
    !conditions.has(field)
    && field !== 'registrationRightsValue'
    && !(field === 'documentForm' && documentFormIndependentAmount !== undefined)
  );
}

export function findTariffVariant(id: string): TariffVariant | undefined {
  return tariffVariants.find((variant) => variant.id === id);
}

export function formatDzd(value: number): string {
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 4, minimumFractionDigits: 0 }).format(value);
}

export const tariffAmbiguityCount = tariffVariants.filter((variant) => variant.verification?.status === 'ambiguous').length;
