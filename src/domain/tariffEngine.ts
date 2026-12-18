import tariffSource from '../../honoraires_notaire_08-243.json';

export type DocumentForm = 'brevet' | 'minute';
export type BracketMode = 'cumulative' | 'whole_by_range';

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
  minimum?: { amount?: number } | null;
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
export const tariffMinimumRuleApplication = (
  tariffSource as unknown as {
    calculationRules?: { proportionalMinimum?: { engineApplication?: string } };
  }
).calculationRules?.proportionalMinimum?.engineApplication;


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

function isValidNonNegativeDzd(value: number | undefined): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function bracketContains(bracket: Bracket, value: number): boolean {
  const lowerOk = bracket.fromInclusive === false ? value > bracket.from : value >= bracket.from;
  const upperOk = bracket.to === null || (bracket.toInclusive === false ? value < bracket.to : value <= bracket.to);
  return lowerOk && upperOk;
}

function bracketRatePercent(bracket: Bracket): number | undefined {
  const percent = typeof bracket.ratePercent === 'number' ? bracket.ratePercent : undefined;
  const fromBasisPoints = typeof bracket.rateBp === 'number' ? bracket.rateBp / 100 : undefined;

  if (percent !== undefined && (!Number.isFinite(percent) || percent < 0)) return undefined;
  if (fromBasisPoints !== undefined && (!Number.isFinite(fromBasisPoints) || fromBasisPoints < 0)) return undefined;
  if (percent !== undefined && fromBasisPoints !== undefined && Math.abs(percent - fromBasisPoints) > 0.0000001) {
    return undefined;
  }
  return percent ?? fromBasisPoints;
}

function validateBracketTable(brackets: Bracket[]): string | undefined {
  if (!brackets.length) return 'جدول الشرائح فارغ.';

  let previousUpper: number | null = null;
  if (brackets[brackets.length - 1].to !== null) return 'آخر شريحة لا تغطي القيم الأعلى.';
  for (let index = 0; index < brackets.length; index += 1) {
    const bracket = brackets[index];
    if (!Number.isSafeInteger(bracket.from) || bracket.from < 1) return 'بداية إحدى الشرائح غير صالحة.';
    if (bracket.to !== null && (!Number.isSafeInteger(bracket.to) || bracket.to < 1)) return 'نهاية إحدى الشرائح غير صالحة.';

    const lower = bracket.from + (bracket.fromInclusive === false ? 1 : 0);
    const upper = bracket.to === null ? null : bracket.to - (bracket.toInclusive === false ? 1 : 0);
    if (upper !== null && upper < lower) return 'حدود إحدى الشرائح معكوسة أو فارغة.';
    if (index === 0 && lower !== 1) return 'جدول الشرائح لا يبدأ من الدينار الأول.';
    if (index > 0) {
      if (previousUpper === null) return 'توجد شريحة بعد شريحة مفتوحة النهاية.';
      if (lower <= previousUpper) return 'توجد شرائح متداخلة في جدول التعريفة.';
      if (lower !== previousUpper + 1) return 'توجد فجوة بين شرائح جدول التعريفة.';
    }
    previousUpper = upper;
  }
  return undefined;
}

function applyExplicitLimits(
  variant: TariffVariant,
  amount: number,
  lines: CalculationLine[],
): { amount: number; lines: CalculationLine[] } | null {
  if (!Number.isFinite(amount) || amount < 0 || amount > Number.MAX_SAFE_INTEGER) return null;
  const minimum = variant.minimum?.amount;
  const maximum = variant.maximum?.amount;
  if (minimum !== undefined && (!Number.isFinite(minimum) || minimum < 0 || minimum > Number.MAX_SAFE_INTEGER)) return null;
  if (maximum !== undefined && (!Number.isFinite(maximum) || maximum < 0 || maximum > Number.MAX_SAFE_INTEGER)) return null;
  if (minimum !== undefined && maximum !== undefined && minimum > maximum) return null;

  let finalAmount = amount;
  const finalLines = [...lines];
  if (minimum !== undefined && finalAmount < minimum) {
    finalAmount = minimum;
    finalLines.push({
      label: 'الحد الأدنى الصريح',
      detail: 'تم تطبيق الحد الأدنى المذكور صراحةً في نص هذا البند.',
      amount: minimum,
    });
  }
  if (maximum !== undefined && finalAmount > maximum) {
    finalAmount = maximum;
    finalLines.push({
      label: 'الحد الأقصى الصريح',
      detail: 'تم تطبيق الحد الأقصى المحدد صراحةً لهذا البند.',
      amount: maximum,
    });
  }
  return { amount: roundDisplay(finalAmount), lines: finalLines };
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
    const effectiveLower = bracket.from + (bracket.fromInclusive === false ? 1 : 0);
    const effectiveUpper = bracket.to === null
      ? base
      : bracket.to - (bracket.toInclusive === false ? 1 : 0);
    const lower = Math.max(1, effectiveLower);
    const upper = Math.min(base, effectiveUpper);
    const portion = Math.max(0, upper - lower + 1);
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
  return Number.isFinite(total) ? { amount: roundDisplay(total), lines } : null;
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

  for (const [field, value] of [
    ['actValue', input.actValue],
    ['registrationRightsValue', input.registrationRightsValue],
    ['unitCount', input.unitCount],
    ['durationMinutes', input.durationMinutes],
  ] as Array<[string, number | undefined]>) {
    if (value !== undefined && !isValidNonNegativeDzd(value)) {
      return {
        status: 'not-computable',
        lines: [],
        warning: `قيمة «${field}» يجب أن تكون مبلغاً صحيحاً موجباً أو صفراً بالدينار الجزائري.`,
      };
    }
  }

  if (calc.kind === 'fixed') {
    const form = input.documentForm;
    const amount = calc.amount
      ?? (form ? calc.byForm?.[form] : undefined)
      ?? fixedAmountWithoutDocumentForm(calc);
    if (amount === undefined) return { status: 'needs-input', lines: [], missingInputs: ['documentForm'] };
    const limited = applyExplicitLimits(variant, amount, [
      { label: 'الرسم الثابت', detail: `المبلغ الثابت المنصوص عليه في التعريفة: ${amount.toLocaleString('fr-FR')} دج.`, amount },
    ]);
    if (!limited) return { status: 'not-computable', lines: [], warning: 'بيانات الحد الأدنى أو الأقصى لهذا البند غير صالحة.' };
    return { status: 'ready', amount: limited.amount, lines: limited.lines };
  }

  if (calc.kind === 'per_unit') {
    const rawBase = calc.base === 'durationMinutes' ? input.durationMinutes : input.unitCount;
    if (rawBase === undefined || rawBase <= 0) {
      return { status: 'needs-input', lines: [], missingInputs: [calc.base ?? 'unitCount'] };
    }
    const unitSize = calc.unitSize ?? 1;
    const amountPerUnit = calc.amountPerUnit;
    if (!Number.isSafeInteger(unitSize) || unitSize <= 0 || typeof amountPerUnit !== 'number' || !Number.isFinite(amountPerUnit) || amountPerUnit < 0) {
      return { status: 'not-computable', lines: [], warning: 'حجم وحدة العمل أو أجرها غير محدد بصورة رقمية صالحة.' };
    }
    const quotient = rawBase / unitSize;
    if (!Number.isInteger(quotient) && calc.partialUnit !== 'count_as_full') {
      return { status: 'not-computable', lines: [], warning: 'التعريفة لا تحدد كيفية احتساب الجزء من وحدة العمل؛ لا يمكن استنتاجه.' };
    }
    const units = calc.partialUnit === 'count_as_full' ? Math.ceil(quotient) : quotient;
    const amount = units * amountPerUnit;
    const limited = applyExplicitLimits(variant, amount, [
      { label: 'وحدات العمل', detail: `${units} وحدة × ${amountPerUnit.toLocaleString('fr-FR')} دج.`, amount: roundDisplay(amount) },
    ]);
    if (!limited) return { status: 'not-computable', lines: [], warning: 'بيانات الحد الأدنى أو الأقصى لهذا البند غير صالحة.' };
    return { status: 'ready', amount: limited.amount, lines: limited.lines };
  }

  if (calc.kind === 'brackets') {
    const actValue = input.actValue ?? 0;
    const registrationValue = input.registrationRightsValue ?? actValue;
    const base = calc.base === 'baseValue' ? Math.max(actValue, registrationValue) : actValue;
    if (!Number.isSafeInteger(base) || base <= 0) return { status: 'needs-input', lines: [], missingInputs: ['actValue'] };

    const bracketTableError = validateBracketTable(calc.brackets ?? []);
    if (bracketTableError) {
      return { status: 'not-computable', lines: [], warning: bracketTableError };
    }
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

    const limited = applyExplicitLimits(variant, calculated.amount, calculated.lines);
    if (!limited) {
      return { status: 'not-computable', lines: [], warning: 'بيانات الحد الأدنى أو الأقصى لهذا البند غير صالحة.' };
    }
    const amount = limited.amount;
    const lines = limited.lines;
    const actDetail = registrationValue > actValue
      ? `وعاء الحساب هو قيمة التسجيل الأعلى: ${base.toLocaleString('fr-FR')} دج.`
      : `وعاء الحساب هو قيمة العقد: ${base.toLocaleString('fr-FR')} دج.`;
    lines.unshift({ label: 'وعاء الأتعاب', detail: actDetail, amount: base });
    return {
      status: 'ready',
      amount,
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
