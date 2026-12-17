export type StampScenario =
  | 'manual'
  | 'official_document'
  | 'receipt_proportional'
  | 'receipt_fixed'
  | 'electronic_receipt'
  | 'bank_cash_deposit'
  | 'cheque_or_bank_transfer'
  | 'public_accountant_receipt'
  | 'not_applicable';

export type StampPaper = 'register' | 'normal' | 'half_normal';
export type StampStatus = 'calculated' | 'manual' | 'needs-input' | 'not-applicable';

export type StampInput = {
  scenario: StampScenario;
  sheetCount?: number;
  paper?: StampPaper;
  qualifyingSingleSidedReduction?: boolean;
  receiptAmount?: number;
  chequeOrTransferConditionsMet?: boolean;
};

export const NOTARIAL_SPECIAL_REGISTER_STAMP = 30;

/**
 * Article 61, Code du Timbre: a notarial act that is not exempt from
 * registration bears a fixed stamp on the special register, at the Article 58
 * half-normal-sheet rate (30 DZD after Finance Law 2025).
 */
export function calculateNotarialRegisterStamp(isSubjectToRegistration: boolean): StampResult {
  return isSubjectToRegistration
    ? {
        status: 'calculated',
        amount: NOTARIAL_SPECIAL_REGISTER_STAMP,
        rateLabel: 'مبلغ ثابت على السجل الخاص',
        explanation: 'طابع ثابت 30 دج على السجل الخاص للعقد التوثيقي غير المعفى من التسجيل، وفق المادة 61 والمادة 58 بعد تعديل 2025.',
      }
    : {
        status: 'not-applicable',
        amount: 0,
        explanation: 'لم يتم تفعيل طابع السجل الخاص؛ لا يطبق إلا على العقد التوثيقي غير المعفى من التسجيل.',
      };
}

export type StampResult = {
  status: StampStatus;
  amount?: number;
  rateLabel?: string;
  explanation: string;
};

const SHEET_RATE: Record<StampPaper, number> = {
  register: 80,
  normal: 60,
  half_normal: 30,
};

function isValidPositiveInteger(value: number | undefined): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function isValidNonNegativeInteger(value: number | undefined): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

/**
 * Article 58, Code du timbre, as amended by Article 43 of Finance Law 2025:
 * register paper 80 DA, normal paper 60 DA, half normal sheet 30 DA.
 * The half-rate is conditional on use of one side for a manuscript over one
 * page and cancellation of the unused side by a DGI-authorised procedure.
 * Article 60 maintains a 30 DA minimum stamp where the reduced-size rule applies.
 */
export function calculateVolumetricStamp(input: StampInput): StampResult {
  if (!isValidNonNegativeInteger(input.sheetCount)) {
    return {
      status: 'needs-input',
      explanation: 'أدخل عدد الأوراق الخاضعة للطابع الحجمي كعدد صحيح موجب أو صفر.',
    };
  }
  if (input.sheetCount === 0) {
    return {
      status: 'not-applicable',
      amount: 0,
      explanation: 'لا توجد نسخ أو مستخرجات خاضعة للطابع الحجمي في هذه العملية؛ يبقى طابع السجل الخاص خياراً مستقلاً عند تحقق شرط المادة 61.',
    };
  }
  if (!input.paper) {
    return { status: 'needs-input', explanation: 'حدد نوع الورق قبل حساب الطابع الحجمي.' };
  }

  const fullRate = SHEET_RATE[input.paper];
  const reductionEligible = input.qualifyingSingleSidedReduction === true && input.sheetCount > 1;
  const discountedRate = Math.max(30, fullRate / 2);
  const ratePerSheet = reductionEligible ? discountedRate : fullRate;
  const amount = ratePerSheet * input.sheetCount;

  return {
    status: 'calculated',
    amount,
    rateLabel: `${ratePerSheet} دج لكل ورقة`,
    explanation: reductionEligible
      ? `تم احتساب ${ratePerSheet} دج عن كل ورقة بعد تطبيق التخفيض المشروط، مع احترام الحد الأدنى 30 دج للورقة.`
      : `تم احتساب ${fullRate} دج عن كل ورقة من نوع ${input.paper === 'register' ? 'ورق السجل' : input.paper === 'normal' ? 'الورق العادي' : 'نصف صفحة'}.`,
  };
}

/**
 * Article 100, Code du timbre, as amended by Article 46 of Finance Law 2025.
 * The proportional stamp applies to qualifying private-law instruments that
 * evidence payment/release, not automatically to every notarial act or receipt.
 */
export function calculateProportionalReceiptStamp(receiptAmount: number | undefined): StampResult {
  if (!isValidNonNegativeInteger(receiptAmount)) {
    return {
      status: 'needs-input',
      explanation: 'أدخل مبلغ السند أو المخالصة لتحديد ما إذا كان يخضع للطابع النسبي.',
    };
  }
  if (receiptAmount <= 300) {
    return {
      status: 'not-applicable',
      amount: 0,
      explanation: 'المبلغ لا يتجاوز 300 دج؛ لا ينشأ عنه الرسم النسبي وفق الشرائح الحالية.',
    };
  }

  const tariffPerHundred = receiptAmount <= 30000 ? 1 : receiptAmount <= 100000 ? 1.5 : 2;
  const tranches = Math.ceil(receiptAmount / 100);
  const calculated = tranches * tariffPerHundred;
  const amount = Math.max(5, calculated);

  return {
    status: 'calculated',
    amount,
    rateLabel: `${tariffPerHundred} دج لكل 100 دج أو جزء منها`,
    explanation: `عدد الأقساط: ${tranches}؛ الرسم ${tariffPerHundred} دج عن كل 100 دج أو جزء منها، مع حد أدنى 5 دج.`,
  };
}

/**
 * Article 100-II: a flat 50 DA applies only to the listed pure receipts and
 * cash-deposit receipts. This choice must be deliberate; it is not the
 * universal stamp for every document.
 */
export function evaluateStamp(input: StampInput): StampResult {
  switch (input.scenario) {
    case 'official_document':
      return calculateVolumetricStamp(input);
    case 'receipt_proportional':
      return calculateProportionalReceiptStamp(input.receiptAmount);
    case 'receipt_fixed':
      return {
        status: 'calculated',
        amount: 50,
        rateLabel: 'مبلغ ثابت',
        explanation: 'رسم مخالصة موحد 50 دج؛ اختر هذا النوع فقط إذا كان السند من الإيصالات المحددة في المادة 100-ثانياً.',
      };
    case 'electronic_receipt':
      return {
        status: 'not-applicable',
        amount: 0,
        explanation: 'إيصال دفع إلكتروني: معفى من رسم المادة 100-أولاً وفق المادة 258 خامساً.',
      };
    case 'bank_cash_deposit':
      return {
        status: 'not-applicable',
        amount: 0,
        explanation: 'إيصال إيداع نقدي لدى بنك أو مؤسسة مماثلة: معفى من رسم المادة 100-أولاً وفق المادة 258 رابعاً.',
      };
    case 'cheque_or_bank_transfer':
      if (input.chequeOrTransferConditionsMet !== true) {
        return {
          status: 'needs-input',
          explanation: 'أكد استيفاء بيانات المادة 258 قبل تطبيق الإعفاء: تاريخ الشيك ورقمه والجهة المسحوب عليها أو بيانات التحويل وتاريخ تنفيذه والبنوك المعنية.',
        };
      }
      return {
        status: 'not-applicable',
        amount: 0,
        explanation: 'تم تأكيد وجود البيانات الإلزامية للسداد بشيك أو تحويل؛ لا يستحق طابع المخالصة وفق الإعفاء القانوني.',
      };
    case 'public_accountant_receipt':
      return {
        status: 'not-applicable',
        amount: 0,
        explanation: 'المخالصة الصادرة أو المستلمة من محاسب عمومي معفاة من رسم المادة 100 وفق المادة 102، مع مراعاة الاستثناءات القانونية.',
      };
    case 'not_applicable':
      return {
        status: 'not-applicable',
        amount: 0,
        explanation: 'تم تحديد أن رسم الطابع لا ينطبق على هذه الحالة.',
      };
    case 'manual':
    default:
      return {
        status: 'manual',
        explanation: 'أدخل مبلغ الطابع بعد تحديد طبيعته القانونية أو نوع المستند.',
      };
  }
}

export function formatStampAmount(value: number): string {
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(value);
}
