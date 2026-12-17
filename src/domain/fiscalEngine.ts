export type FiscalScenario =
  | 'manual'
  | 'immovable_sale'
  | 'immovable_sale_promise'
  | 'immovable_promise_execution'
  | 'immovable_promise_resiliation'
  | 'immovable_lease'
  | 'immovable_partition'
  | 'mortgage_inscription';

export type FiscalLineStatus = 'calculated' | 'manual' | 'needs-input' | 'needs-choice' | 'not-applicable';

export type FiscalLine = {
  status: FiscalLineStatus;
  amount?: number;
  rateLabel?: string;
  explanation: string;
};

export type FiscalInput = {
  scenario: FiscalScenario;
  taxableBase?: number;
  leaseDurationYears?: number;
  ijaraMuntahiaBitamlik?: boolean;
  hasAdditionalProportionalProvision?: boolean;
};

export type FiscalResult = {
  registration: FiscalLine;
  publicity: FiscalLine;
  note: string;
  isComplete: boolean;
};

function validBase(value: number | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function percentage(base: number | undefined, rate: number, label: string): FiscalLine {
  if (!validBase(base) || base <= 0) {
    return {
      status: 'needs-input',
      explanation: 'أدخل الوعاء الخاضع للرسم بعد استبعاد أي جزء معفى قانوناً.',
      rateLabel: label,
    };
  }
  const amount = Number((base * rate / 100).toFixed(4));
  return {
    status: 'calculated',
    amount,
    rateLabel: label,
    explanation: `احتساب ${label} على وعاء قدره ${base.toLocaleString('fr-FR')} دج.`,
  };
}

function manualLine(explanation: string): FiscalLine {
  return { status: 'manual', explanation };
}

function fixedLine(amount: number, explanation: string): FiscalLine {
  return { status: 'calculated', amount, rateLabel: 'مبلغ ثابت', explanation };
}

export function evaluateFiscalFees(input: FiscalInput): FiscalResult {
  const noApplicableRegistration = manualLine('هذه الحالة لا يحددها هذا الحساب المختصر؛ أدخل حق التسجيل وفق تصفيته.');
  const noApplicablePublicity = manualLine('أدخل رسم الإشهار بعد التحقق من نوع الإجراء والإعفاءات.');
  let registration = noApplicableRegistration;
  let publicity = noApplicablePublicity;
  let note = 'أدخل الوعاء الخاضع للرسم بعد مراعاة أي إعفاء أو تخفيض ينطبق على المعاملة.';

  switch (input.scenario) {
    case 'manual':
      note = 'الإدخال اليدوي: لا تُطبّق أي نسبة تلقائياً.';
      break;

    case 'immovable_sale':
      registration = percentage(input.taxableBase, 5, '5%');
      publicity = percentage(input.taxableBase, 1, '1%');
      note = 'لبيع عقار عادي خاضع للحقوق، بعد تحديد الوعاء الخاضع لأي إعفاء. لا تختَر هذا السيناريو للعقار المعفى أو المعاملة ذات النظام الخاص.';
      break;

    case 'immovable_sale_promise':
      registration = percentage(input.taxableBase, 2.5, '2.5%');
      publicity = percentage(input.taxableBase, 1, '1%');
      note = 'لوعد ببيع عقار يتضمن الثمن والأجل ويخضع لإجراء الإشهار، مع مراعاة الإعفاءات والقواعد الخاصة.';
      break;

    case 'immovable_promise_execution':
      registration = percentage(input.taxableBase, 2.5, '2.5%');
      if (input.hasAdditionalProportionalProvision === undefined) {
        publicity = {
          status: 'needs-choice',
          explanation: 'حدد ما إذا كان عقد تحقيق الوعد يتضمن حكماً مستقلاً آخر خاضعاً لرسم نسبي.',
        };
      } else if (input.hasAdditionalProportionalProvision) {
        publicity = manualLine('يتضمن العقد حكماً مستقلاً؛ يلزم تصفية الإشهار وفق طبيعة ذلك الحكم.');
      } else {
        publicity = fixedLine(2000, 'رسم ثابت عند عدم وجود حكم آخر يفتح رسماً نسبياً مستقلاً.');
      }
      note = 'تحقيق وعد بيع عقار: حق التسجيل 2.5%. لا يُثبت رسم الإشهار الثابت إلا بعد تأكيد عدم وجود حكم مستقل يفتح رسماً نسبياً.';
      break;

    case 'immovable_promise_resiliation':
      registration = fixedLine(5000, 'مبلغ ثابت لفسخ وعد بيع عقار قبل تنفيذه.');
      publicity = manualLine('يلزم فحص طبيعة إجراء الإشهار عند الفسخ؛ لم يُفعّل له مبلغ آلي هنا.');
      note = 'الفسخ المقصود هو فسخ وعد البيع قبل تنفيذه، وليس فسخ عقد بيع منجز.';
      break;

    case 'immovable_lease':
      registration = manualLine('حق تسجيل عقد الإيجار يتطلب تصفية مستقلة وفق نوع الإيجار ومدته.');
      if (input.ijaraMuntahiaBitamlik && (input.leaseDurationYears ?? 0) >= 12) {
        publicity = fixedLine(2000, 'مبلغ ثابت للإيجارات التي تبلغ مدتها 12 سنة أو أكثر في صيغة الإيجار المنتهي بالتمليك.');
      } else {
        publicity = percentage(input.taxableBase, 0.5, '0.50%');
      }
      note = 'بالنسبة للإيجار العادي، يجب أن يمثل الوعاء مجموع الإيجارات المتبقية لكامل المدة، لا قيمة العقار. لا تُطبق قاعدة 2.000 دج إلا على الإيجار المنتهي بالتمليك لمدة 12 سنة أو أكثر.';
      break;

    case 'immovable_partition':
      registration = manualLine('حق تسجيل القسمة يحتاج إلى فحص طبيعة القسمة والحصص والإعفاءات.');
      publicity = percentage(input.taxableBase, 0.5, '0.50%');
      note = 'الإشهار في القسمة العقارية يحتسب على الوعاء الذي تقرره تصفية القسمة، بعد مراعاة الإعفاءات.';
      break;

    case 'mortgage_inscription':
      registration = manualLine('حق تسجيل الرهن لا يُستنتج من رسم الإشهار.');
      publicity = fixedLine(6000, 'رسم ثابت لقيد الرهن الرسمي أو تجديده في الحالة العامة.');
      note = 'لا يشمل هذا السيناريو الإعفاءات الخاصة أو التكاليف الإضافية المرتبطة بإجراء آخر.';
      break;
  }

  const isComplete = registration.status !== 'needs-input'
    && registration.status !== 'needs-choice'
    && publicity.status !== 'needs-input'
    && publicity.status !== 'needs-choice';

  return { registration, publicity, note, isComplete };
}

export function formatFiscalAmount(value: number): string {
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 4, minimumFractionDigits: 0 }).format(value);
}
