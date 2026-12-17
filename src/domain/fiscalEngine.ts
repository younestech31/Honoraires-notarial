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
  base?: number;
  rateLabel?: string;
  explanation: string;
};

export type FiscalInput = {
  scenario: FiscalScenario;
  registrationBase?: number;
  publicityBase?: number;
  leaseDurationYears?: number;
  ijaraMuntahiaBitamlik?: boolean;
};

export type FiscalResult = {
  registration: FiscalLine;
  publicity: FiscalLine;
  note: string;
  isComplete: boolean;
};

function validBase(value: number | undefined): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function percentage(base: number | undefined, rate: number, label: string): FiscalLine {
  if (!validBase(base)) {
    return {
      status: 'needs-input',
      explanation: 'أدخل الوعاء المعتمد لهذا الرسم بعد مراعاة القيمة التجارية والإعفاءات والتخفيضات.',
      rateLabel: label,
    };
  }
  const amount = Number((base * rate / 100).toFixed(2));
  return {
    status: 'calculated',
    amount,
    base,
    rateLabel: label,
    explanation: `احتساب ${label} على وعاء مستقل قدره ${base.toLocaleString('fr-FR')} دج.`,
  };
}

function manualLine(explanation: string): FiscalLine {
  return { status: 'manual', explanation };
}

function fixedLine(amount: number, explanation: string): FiscalLine {
  return { status: 'calculated', amount, rateLabel: 'مبلغ ثابت', explanation };
}

/**
 * Standard scenarios only. Special regimes, exemptions, subsidised housing,
 * real-estate developer shares, and unusual transaction structures remain
 * manual until their applicable tax treatment is supplied and verified.
 */
export function evaluateFiscalFees(input: FiscalInput): FiscalResult {
  let registration = manualLine('أدخل حق التسجيل بعد تحديد طبيعة العقد والوعاء والإعفاءات التي تنطبق عليه.');
  let publicity = manualLine('أدخل رسم الإشهار بعد تحديد نوع الإجراء والوعاء المعتمد.');

  let note = 'يُدخل وعاء التسجيل ووعاء الإشهار كلٌّ على حدة؛ لا تفترض تطابقهما ولا تعمم نسبة واحدة على جميع الوثائق.';

  switch (input.scenario) {
    case 'manual':
      note = 'الإدخال اليدوي: أدخل حق التسجيل ورسم الإشهار كلّاً على حدة، أو حدّد أن أحدهما لا ينطبق.';
      break;

    case 'immovable_sale':
      registration = percentage(input.registrationBase, 5, '5%');
      publicity = percentage(input.publicityBase, 1, '1%');
      note = 'بيع عقار عادي خاضع للحقوق: 5% للتسجيل وفق المادة 252، و1% للإشهار وفق المادة 353-2. يجب التحقق من القيمة التجارية والإعفاءات والأنظمة الخاصة قبل اعتماد الوعاء.';
      break;

    case 'immovable_sale_promise':
      registration = percentage(input.registrationBase, 2.5, '2.5%');
      publicity = percentage(input.publicityBase, 1, '1%');
      note = 'وعد ببيع عقار مستوفٍ لشروطه: 2.5% للتسجيل، و1% للإشهار. أدخل وعاء كل رسم مستقلاً.';
      break;

    case 'immovable_promise_execution':
      registration = percentage(input.registrationBase, 2.5, '2.5%');
      publicity = percentage(input.publicityBase, 1, '1%');
      note = 'تحقيق وعد البيع: 2.5% للتسجيل، و1% للإشهار في الحالة العامة، مع مراجعة الإعفاءات وطبيعة السند المشهر.';
      break;

    case 'immovable_promise_resiliation':
      registration = fixedLine(5000, 'حق تسجيل ثابت 5.000 دج لفسخ وعد بيع العقار قبل تنفيذه.');
      publicity = manualLine('رسم الإشهار عند الفسخ لا يُستنتج تلقائياً؛ تحقق من نوع الإجراء المسجل.');
      note = 'هذا السيناريو خاص بفسخ وعد البيع قبل التنفيذ، وليس فسخ بيع منجز.';
      break;

    case 'immovable_lease':
      registration = manualLine('حق تسجيل الإيجار يتوقف على مدة العقد وطبيعته وقواعد تصفيته؛ لا يُستنتج من رسم الإشهار.');
      if (input.ijaraMuntahiaBitamlik) {
        if (!Number.isSafeInteger(input.leaseDurationYears) || (input.leaseDurationYears ?? 0) <= 0) {
          publicity = {
            status: 'needs-input',
            explanation: 'أدخل مدة الإيجار بالسنوات لتحديد ما إذا كانت قاعدة الإجارة المنتهية بالتمليك طويلة المدة تنطبق.',
          };
        } else if (input.leaseDurationYears! >= 12) {
          publicity = fixedLine(2000, 'رسم ثابت 2.000 دج لإيجار منتهٍ بالتمليك إذا بلغت مدته 12 سنة أو أكثر.');
        } else {
          publicity = percentage(input.publicityBase, 0.5, '0.50%');
        }
      } else {
        publicity = percentage(input.publicityBase, 0.5, '0.50%');
      }
      note = 'الإشهار في الإيجار: 0.5% على قيمة العقار المصرح بها، مع مراعاة ألا يقل الوعاء عن أساس التسجيل وفق المادة 353-12. في الإجارة المنتهية بالتمليك لمدة 12 سنة أو أكثر يطبق رسم ثابت 2.000 دج على الإيجار؛ أما نقل ملكية العقار لاحقاً فيحتاج إلى معالجة مستقلة.';
      break;

    case 'immovable_partition':
      registration = manualLine('حق تسجيل القسمة يتوقف على طبيعة القسمة والحصص والإعفاءات؛ يلزم إدخاله بعد التصفية.');
      publicity = percentage(input.publicityBase, 0.5, '0.50%');
      note = 'القسمة العقارية: رسم الإشهار 0.5% على الوعاء المصرح به وفق المادة 353-2. حق التسجيل يبقى مستقلاً ويحتاج إلى تصفية نوع القسمة.';
      break;

    case 'mortgage_inscription':
      registration = manualLine('حق تسجيل الرهن يحتاج إلى تصفية مستقلة ولا يُستنتج من رسم الإشهار.');
      publicity = fixedLine(6000, 'رسم ثابت 6.000 دج لقيد الرهن في الحالة العامة وفق المادة 353-2.');
      note = 'هذا السيناريو لا يغطي التخفيض أو الشطب أو التجديد أو الإعفاءات الخاصة؛ اختر الإجراء الصحيح قبل الاعتماد.';
      break;
  }

  const isComplete = [registration, publicity].every(
    (line) => line.status === 'calculated' || line.status === 'not-applicable',
  );

  return { registration, publicity, note, isComplete };
}

export function formatFiscalAmount(value: number): string {
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(value);
}
