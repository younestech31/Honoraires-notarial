import React, { useMemo, useState } from 'react';
import { calculateFeeTotal, calculateNotaryVat } from './src/domain/feeTotals';
import { calculateNotarialRegisterStamp, evaluateStamp, formatStampAmount, StampPaper, StampScenario } from './src/domain/stampEngine';
import {
  FlatList, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView,
  SafeAreaView, StatusBar, StyleSheet, Text, TextInput, View, useWindowDimensions
} from 'react-native';
import {
  BracketMode, DocumentForm, EvaluationInput, EvaluationResult,
  evaluateTariff, formatDzd, requiredUiInputs, tariffVariants
} from './src/domain/tariffEngine';
import {
  evaluateFiscalFees, FiscalScenario, formatFiscalAmount
} from './src/domain/fiscalEngine';

const C = {
  navy: '#172C43', navy2: '#263F59', gold: '#BE975E', bg: '#F2F4F6',
  white: '#FFFFFF', ink: '#1B2D40', muted: '#7D8996', line: '#E8ECF0',
  soft: '#F7F8FA', green: '#557A68', amber: '#987542', red: '#A45E53'
};
type Sheet = 'picker' | 'details' | 'treasury' | 'fiscalPicker' | 'stampPicker' | null;

const STAMP_SCENARIOS: { id: StampScenario; label: string; hint: string }[] = [
  { id: 'official_document', label: 'طابع حجمي على عقد رسمي أو نسخة', hint: 'بحسب نوع الورق وعدد الأوراق' },
  { id: 'receipt_proportional', label: 'طابع نسبي على سند دفع أو إبراء', hint: 'بحسب مبلغ السند الخاضع' },
  { id: 'receipt_fixed', label: 'طابع مخالصة ثابت', hint: 'لأنواع الإيصالات المحددة قانوناً فقط' },
  { id: 'electronic_receipt', label: 'إيصال دفع إلكتروني', hint: 'معفى من الطابع النسبي في الحالة المنصوص عليها' },
  { id: 'bank_cash_deposit', label: 'إيصال إيداع نقدي لدى بنك', hint: 'إعفاء محدد وفق المادة 258 رابعاً' },
  { id: 'cheque_or_bank_transfer', label: 'شيك أو تحويل بنكي/بريدي', hint: 'الإعفاء مشروط باستيفاء بيانات المادة 258' },
  { id: 'public_accountant_receipt', label: 'مخالصة محاسب عمومي', hint: 'مع مراعاة استثناءات المادة 102' },
  { id: 'manual', label: 'إدخال يدوي', hint: 'عند الحاجة إلى تصفية خاصة' },
  { id: 'not_applicable', label: 'لا ينطبق رسم الطابع', hint: 'تحديد صريح لعدم الاستحقاق' },
];

const PAPER_OPTIONS: { id: StampPaper; label: string; rate: string }[] = [
  { id: 'register', label: 'ورق السجل', rate: '80 دج / ورقة' },
  { id: 'normal', label: 'ورق عادي', rate: '60 دج / ورقة' },
  { id: 'half_normal', label: 'نصف ورقة', rate: '30 دج / ورقة' },
];

const FISCAL_SCENARIOS: { id: FiscalScenario; label: string }[] = [
  { id: 'manual', label: 'إدخال يدوي' },
  { id: 'immovable_sale', label: 'بيع عقار عادي' },
  { id: 'immovable_sale_promise', label: 'وعد ببيع عقار' },
  { id: 'immovable_promise_execution', label: 'تحقيق وعد البيع' },
  { id: 'immovable_promise_resiliation', label: 'فسخ وعد البيع قبل التنفيذ' },
  { id: 'immovable_lease', label: 'إيجار عقار' },
  { id: 'immovable_partition', label: 'قسمة عقارية' },
  { id: 'mortgage_inscription', label: 'قيد رهن رسمي' },
];

function digits(value: string): string { return value.replace(/\D/g, ''); }
function moneyText(value: string): string {
  return digits(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}
function asNumber(value: string): number | undefined {
  const normalized = digits(value);
  return normalized.length > 0 ? Number(normalized) : undefined;
}

function FieldInput(props: {
  label: string;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  return (
    <View style={styles.inputGroup}>
      <Text style={styles.fieldLabel}>{props.label}</Text>
      <View style={styles.inputBox}>
        <TextInput
          value={moneyText(props.value)}
          onChangeText={(value) => props.onChange(digits(value))}
          keyboardType="number-pad"
          placeholder={props.placeholder ?? 'أدخل المبلغ'}
          placeholderTextColor="#AAB3BD"
          style={styles.valueInput}
          textAlign="right"
          selectionColor={C.gold}
        />
        <Text style={styles.currency}>دج</Text>
      </View>
    </View>
  );
}

function NativeSheet(props: {
  visible: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <Modal visible={props.visible} transparent animationType="slide" onRequestClose={props.onClose}>
      <View style={styles.modalBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={props.onClose} />
        <SafeAreaView style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <View style={styles.sheetHeadText}>
              <Text style={styles.sheetTitle}>{props.title}</Text>
              {!!props.subtitle && <Text style={styles.sheetSubtitle}>{props.subtitle}</Text>}
            </View>
            <Pressable onPress={props.onClose} style={styles.closeButton} accessibilityRole="button" accessibilityLabel="إغلاق">
              <Text style={styles.closeButtonText}>×</Text>
            </Pressable>
          </View>
          {props.children}
        </SafeAreaView>
      </View>
    </Modal>
  );
}

export default function App() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [registrationBase, setRegistrationBase] = useState('');
  const [showRegistrationBase, setShowRegistrationBase] = useState(false);
  const [form, setForm] = useState<DocumentForm | undefined>();
  const [units, setUnits] = useState('');
  const [minutes, setMinutes] = useState('');
  const [bracketMode, setBracketMode] = useState<BracketMode | undefined>();
  const [search, setSearch] = useState('');
  const [sheet, setSheet] = useState<Sheet>(null);
  const [registrationFee, setRegistrationFee] = useState('');
  const [publicityFee, setPublicityFee] = useState('');
  const [registrationNotApplicable, setRegistrationNotApplicable] = useState(false);
  const [publicityNotApplicable, setPublicityNotApplicable] = useState(false);
  const [stampFee, setStampFee] = useState('');
  const [otherFee, setOtherFee] = useState('');
  const [fiscalScenario, setFiscalScenario] = useState<FiscalScenario>('manual');
  const [registrationBaseOverride, setRegistrationBaseOverride] = useState('');
  const [publicityBaseOverride, setPublicityBaseOverride] = useState('');
  const [leaseDuration, setLeaseDuration] = useState('');
  const [ijaraMuntahia, setIjaraMuntahia] = useState(false);
  const [stampScenario, setStampScenario] = useState<StampScenario>('manual');
  const [stampSheets, setStampSheets] = useState('');
  const [stampPaper, setStampPaper] = useState<StampPaper>('normal');
  const [stampReduction, setStampReduction] = useState(false);
  const [notarialRegisterStamp, setNotarialRegisterStamp] = useState(false);
  const [receiptAmount, setReceiptAmount] = useState('');
  const [chequeTransferConditionsMet, setChequeTransferConditionsMet] = useState(false);
  const { height } = useWindowDimensions();
  const compact = height < 690;

  const variant = selectedId ? tariffVariants.find((v) => v.id === selectedId) : undefined;
  const uiFields = variant ? requiredUiInputs(variant) : [];
  const input: EvaluationInput = {
    actValue: asNumber(amount),
    registrationRightsValue: asNumber(registrationBase),
    documentForm: form,
    unitCount: asNumber(units),
    durationMinutes: asNumber(minutes),
    bracketMode,
  };
  const result: EvaluationResult | undefined = useMemo(
    () => variant ? evaluateTariff(variant, input) : undefined,
    [variant, amount, registrationBase, form, units, minutes, bracketMode ]
  );

  const ready = result?.status === 'ready' && result.amount !== undefined;
  const notaryFee = ready ? result.amount! : undefined;
  const vat = calculateNotaryVat(notaryFee);

  const defaultFiscalBase = Math.max(asNumber(amount) ?? 0, asNumber(registrationBase) ?? 0) || undefined;
  const registrationTaxBase = asNumber(registrationBaseOverride) ?? defaultFiscalBase;
  const requestedPublicityBase = asNumber(publicityBaseOverride) ?? registrationTaxBase ?? defaultFiscalBase;
  const publicityBaseAdjusted = requestedPublicityBase !== undefined
    && registrationTaxBase !== undefined
    && requestedPublicityBase < registrationTaxBase;
  const publicityTaxBase = requestedPublicityBase === undefined
    ? undefined
    : Math.max(requestedPublicityBase, registrationTaxBase ?? 0);

  const fiscalResult = useMemo(() => evaluateFiscalFees({
    scenario: fiscalScenario,
    registrationBase: registrationTaxBase,
    publicityBase: publicityTaxBase,
    leaseDurationYears: asNumber(leaseDuration),
    ijaraMuntahiaBitamlik: ijaraMuntahia,
  }), [fiscalScenario, registrationTaxBase, publicityTaxBase, leaseDuration, ijaraMuntahia]);

  const registrationValue = registrationNotApplicable
    ? 0
    : fiscalResult.registration.amount ?? asNumber(registrationFee);
  const publicityValue = publicityNotApplicable
    ? 0
    : fiscalResult.publicity.amount ?? asNumber(publicityFee);

  const stampResult = useMemo(() => evaluateStamp({
    scenario: stampScenario,
    sheetCount: asNumber(stampSheets),
    paper: stampPaper,
    qualifyingSingleSidedReduction: stampReduction,
    receiptAmount: asNumber(receiptAmount),
    chequeOrTransferConditionsMet: chequeTransferConditionsMet,
  }), [stampScenario, stampSheets, stampPaper, stampReduction, receiptAmount, chequeTransferConditionsMet]);
  const stampValueWithoutRegister = stampResult.amount ?? asNumber(stampFee);
  const registerStampResult = calculateNotarialRegisterStamp(notarialRegisterStamp);
  const registerStampValue = registerStampResult.amount ?? 0;
  const stampValue = stampValueWithoutRegister === undefined
    ? (notarialRegisterStamp ? registerStampValue : undefined)
    : stampValueWithoutRegister + registerStampValue;

  const registrationComplete = fiscalResult.registration.status === 'calculated'
    || fiscalResult.registration.status === 'not-applicable'
    || registrationValue !== undefined;
  const publicityComplete = fiscalResult.publicity.status === 'calculated'
    || fiscalResult.publicity.status === 'not-applicable'
    || publicityValue !== undefined;
  const stampComplete = stampResult.status === 'calculated'
    || stampResult.status === 'not-applicable'
    || stampValueWithoutRegister !== undefined;
  const missingFiscalInput = !registrationComplete || !publicityComplete;
  const missingStampInput = !stampComplete;

  const otherExpensesValue = asNumber(otherFee) ?? 0;
  const manualTotal = (registrationValue ?? 0) + (publicityValue ?? 0)
    + (stampValue ?? 0) + otherExpensesValue;
  const partialSubtotal = notaryFee === undefined
    ? undefined
    : calculateFeeTotal(notaryFee, manualTotal);
  const calculatedSubtotal = notaryFee === undefined || missingFiscalInput || missingStampInput
    ? undefined
    : partialSubtotal;
  const missingInputs = result?.missingInputs ?? [];
  const needsForm = uiFields.includes('documentForm') || missingInputs.includes('documentForm');
  const needsAmount = uiFields.includes('actValue');
  const needsUnits = uiFields.includes('unitCount');
  const needsMinutes = uiFields.includes('durationMinutes');
  const choices = result?.choices ?? [];
  const modeChoices = choices.filter((choice) => choice.id === 'cumulative' || choice.id === 'whole_by_range');

  const filteredVariants = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('ar');
    if (!q) return tariffVariants;
    return tariffVariants.filter((v) =>
      v.displayLabel.toLocaleLowerCase('ar').includes(q)
      || v.id.toLocaleLowerCase().includes(q)
      || String(v.itemNumber).includes(q)
    );
  }, [search]);

  const pickVariant = (id: string) => {
    setSelectedId(id);
    setSheet(null);
    setSearch('');
    setBracketMode(undefined);
    setAmount('');
    setRegistrationBase('');
    setShowRegistrationBase(false);
    setForm(undefined);
    setUnits('');
    setMinutes('');
    setFiscalScenario('manual');
    setRegistrationBaseOverride('');
    setPublicityBaseOverride('');
    setRegistrationFee('');
    setPublicityFee('');
    setRegistrationNotApplicable(false);
    setPublicityNotApplicable(false);
    setStampFee('');
    setOtherFee('');
    setLeaseDuration('');
    setIjaraMuntahia(false);
    setStampScenario('manual');
    setStampSheets('');
    setStampPaper('normal');
    setStampReduction(false);
    setNotarialRegisterStamp(false);
    setReceiptAmount('');
    setChequeTransferConditionsMet(false);
  };

  const reset = () => {
    Keyboard.dismiss();
    setSelectedId(null);
    setAmount('');
    setRegistrationBase('');
    setShowRegistrationBase(false);
    setForm(undefined);
    setUnits('');
    setMinutes('');
    setBracketMode(undefined);
    setRegistrationFee('');
    setPublicityFee('');
    setRegistrationNotApplicable(false);
    setPublicityNotApplicable(false);
    setStampFee('');
    setOtherFee('');
    setFiscalScenario('manual');
    setStampScenario('manual');
    setStampSheets('');
    setStampPaper('normal');
    setStampReduction(false);
    setNotarialRegisterStamp(false);
    setReceiptAmount('');
    setChequeTransferConditionsMet(false);
    setRegistrationBaseOverride('');
    setPublicityBaseOverride('');
    setLeaseDuration('');
    setIjaraMuntahia(false);
  };

  const chooseCalculation = (id: string) => {
    if (id === 'cumulative' || id === 'whole_by_range') setBracketMode(id);
  };

  const toggleRegistrationNotApplicable = () => {
    setRegistrationNotApplicable((value) => !value);
    setRegistrationFee('');
  };
  const togglePublicityNotApplicable = () => {
    setPublicityNotApplicable((value) => !value);
    setPublicityFee('');
  };

  const selectedFiscalScenario = FISCAL_SCENARIOS.find((option) => option.id === fiscalScenario);
  const selectedStampScenario = STAMP_SCENARIOS.find((option) => option.id === stampScenario);
  const totalIsPartial = missingFiscalInput || missingStampInput;
  const totalStatusLabel = !ready
    ? 'الإجمالي'
    : result?.warning
      ? (totalIsPartial ? 'مجموع جزئي مشروط' : 'مجموع مشروط')
      : (totalIsPartial ? 'المجموع الجزئي' : 'المجموع الحالي');
  const totalDescription = !ready
    ? 'أكمل بيانات الأتعاب أولاً'
    : result?.warning
      ? (totalIsPartial
        ? 'مجموع جزئي ومشروط — راجع تفسير الشرائح واستكمل الرسوم'
        : 'مجموع مشروط — راجع تفسير الشرائح قبل الاعتماد')
      : totalIsPartial
        ? 'مجموع جزئي — استكمل الرسوم غير المحددة'
        : 'يشمل الأتعاب والحقوق والرسوم والمصاريف المدخلة';

  const registrationLabel = registrationNotApplicable
    ? 'لا ينطبق · 0 دج'
    : registrationValue === undefined ? 'غير مكتمل' : String(formatDzd(registrationValue)) + ' دج';
  const publicityLabel = publicityNotApplicable
    ? 'لا ينطبق · 0 دج'
    : publicityValue === undefined ? 'غير مكتمل' : String(formatDzd(publicityValue)) + ' دج';
  const stampLabel = stampValueWithoutRegister === undefined && notarialRegisterStamp
    ? '30 دج للسجل الخاص + استكمال'
    : stampValue === undefined
      ? (stampResult.status === 'needs-input' ? 'أكمل البيانات' : stampResult.status === 'manual' ? 'إدخال يدوي' : '—')
      : String(formatStampAmount(stampValue)) + ' دج';
  const otherExpensesLabel = asNumber(otherFee) === undefined ? 'غير مضافة' : String(formatDzd(asNumber(otherFee)!)) + ' دج';

  const changeFiscalScenario = (next: FiscalScenario) => {
    setFiscalScenario(next);
    setRegistrationBaseOverride('');
    setPublicityBaseOverride('');
    setRegistrationFee('');
    setPublicityFee('');
    setRegistrationNotApplicable(false);
    setPublicityNotApplicable(false);
    setLeaseDuration('');
    setIjaraMuntahia(false);
  };

  const changeStampScenario = (next: StampScenario) => {
    setStampScenario(next);
    setStampFee('');
    setStampSheets('');
    setStampPaper('normal');
    setStampReduction(false);
    setNotarialRegisterStamp(false);
    setReceiptAmount('');
    setChequeTransferConditionsMet(false);
  };
  const fiscalLineText = (status: string, amount: number | undefined, fallback: string) => {
    if (amount !== undefined) return `${formatFiscalAmount(amount)} دج`;
    if (status === 'needs-input') return 'أدخل الوعاء';
    if (status === 'needs-choice') return 'يلزم اختيار';
    return fallback;
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView style={styles.keyboardRoot} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.screen, compact && styles.screenCompact]}>
          <View style={styles.header}>
            <View style={styles.brand}>
              <View style={styles.brandMark}><Text style={styles.brandLetter}>م</Text></View>
              <View>
                <Text style={styles.appTitle}>حاسبة الموثق</Text>
                <Text style={styles.appSubtitle}>تقدير الأتعاب والرسوم التوثيقية</Text>
              </View>
            </View>
            <View style={styles.offlinePill}><View style={styles.offlineDot}/><Text style={styles.offlineText}>دون إنترنت</Text></View>
          </View>

          <View style={[styles.card, compact && styles.cardCompact]}>
            <View style={styles.selectBlock}>
              <Text style={styles.fieldLabel}>العملية التوثيقية</Text>
              <Pressable onPress={() => { Keyboard.dismiss(); setSheet('picker'); }} accessibilityRole="button" style={styles.selectButton}>
                <View style={styles.selectedOperationCopy}>
                  <Text numberOfLines={1} style={[styles.selectText, !variant && styles.placeholderText]}>
                    {variant ? variant.itemLabel : 'اختر العملية من التعريفة'}
                  </Text>
                  {!!variant && (
                    <Text numberOfLines={1} style={styles.selectedOperationMeta}>
                      البند {variant.itemNumber} · {variant.label_ar !== variant.itemLabel ? variant.label_ar : variant.id}
                    </Text>
                  )}
                </View>
                <Text style={styles.chevron}>⌄</Text>
              </Pressable>
            </View>

            {variant && (
              <>
                {needsAmount && (
                  <FieldInput label="قيمة العقد أو المبلغ المعتمد" value={amount} onChange={setAmount} />
                )}
                {needsAmount && (
                  <Pressable style={styles.optionalBaseToggle} onPress={() => setShowRegistrationBase((v) => !v)}>
                    <Text style={styles.optionalBaseText}>
                      {showRegistrationBase ? 'إخفاء قيمة التسجيل الإضافية' : 'قيمة التصفية لحقوق التسجيل إذا كانت أعلى'}
                    </Text>
                    <Text style={styles.optionalBaseIcon}>{showRegistrationBase ? '−' : '+'}</Text>
                  </Pressable>
                )}
                {showRegistrationBase && needsAmount && (
                  <FieldInput
                    label="القيمة المعتمدة لدى مصلحة التسجيل"
                    value={registrationBase}
                    onChange={setRegistrationBase}
                    placeholder="اتركه فارغاً إذا كانت نفس قيمة العقد"
                  />
                )}
                {needsUnits && <FieldInput label={variant?.id === '22' ? 'عدد فترات العمل (كل فترة 3 ساعات)' : 'عدد وحدات العمل'} value={units} onChange={setUnits} placeholder={variant?.id === '22' ? 'عدد فترات الثلاث ساعات' : 'عدد الوحدات'} />}
                {needsMinutes && <FieldInput label="مدة العمل بالدقائق" value={minutes} onChange={setMinutes} placeholder="مثال: 75" />}

                {needsForm && (
                  <View style={styles.formRow}>
                    <Text style={styles.fieldLabel}>شكل العقد</Text>
                    <View style={styles.formOptions}>
                      <Pressable onPress={() => setForm('minute')} style={[styles.formChip, form === 'minute' && styles.formChipSelected]}>
                        <Text style={[styles.formChipText, form === 'minute' && styles.formChipTextSelected]}>الأصل (Minute)</Text>
                      </Pressable>
                      <Pressable onPress={() => setForm('brevet')} style={[styles.formChip, form === 'brevet' && styles.formChipSelected]}>
                        <Text style={[styles.formChipText, form === 'brevet' && styles.formChipTextSelected]}>بدون نسخة (Brevet)</Text>
                      </Pressable>
                    </View>
                  </View>
                )}

                {!!result && modeChoices.length > 0 && (
                  <View style={styles.choiceBlock}>
                    <Text style={styles.choiceTitle}>طريقة تطبيق الشرائح غير محسومة في المصدر:</Text>
                    <View style={styles.choiceRow}>
                      {modeChoices.map((choice) => (
                        <Pressable key={choice.id} onPress={() => chooseCalculation(choice.id)} style={[styles.choiceChip, bracketMode === choice.id && styles.choiceChipSelected]}>
                          <Text style={[styles.choiceText, bracketMode === choice.id && styles.choiceTextSelected]}>{choice.label}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                )}

                {result?.status === 'not-computable' && (
                  <View style={styles.warningBox}><Text style={styles.warningText}>{result.warning}</Text></View>
                )}
                {result?.status === 'needs-input' && result.warning && (
                  <View style={styles.warningBox}><Text style={styles.warningText}>{result.warning}</Text></View>
                )}
                {result?.status === 'ready' && result.warning && (
                  <View style={styles.warningBox}>
                    <Text style={styles.warningText}>هذه النتيجة مشروطة بطريقة الحساب التي اخترتها. راجع التفاصيل قبل اعتمادها.</Text>
                  </View>
                )}

                {ready ? (
                  <>
                    <View style={styles.summaryHeader}>
                      <Text style={styles.summaryTitle}>ملخص المبلغ</Text>
                      <View style={result?.warning ? styles.pendingBadge : styles.readyBadge}>
                        <Text style={result?.warning ? styles.pendingBadgeText : styles.readyBadgeText}>
                          {result?.warning ? 'نتيجة مشروطة' : 'تم الحساب'}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.feeGrid}>
                      <View style={styles.feeTile}>
                        <Text style={styles.feeTileLabel}>أتعاب الموثق</Text>
                        <Text style={styles.feeTileValue}>{formatDzd(notaryFee ?? 0)} دج</Text>
                      </View>
                      <View style={styles.feeTile}>
                        <Text style={styles.feeTileLabel}>TVA · 19%</Text>
                        <Text style={styles.feeTileValue}>{vat === undefined ? '—' : `${formatDzd(vat)} دج`}</Text>
                      </View>
                      <Pressable onPress={() => setSheet('treasury')} style={styles.feeTile}>
                        <Text style={styles.feeTileLabel}>حقوق التسجيل</Text>
                        <Text style={styles.feeTileValue}>{registrationLabel}</Text>
                      </Pressable>
                      <Pressable onPress={() => setSheet('treasury')} style={styles.feeTile}>
                        <Text style={styles.feeTileLabel}>الإشهار العقاري</Text>
                        <Text style={styles.feeTileValue}>{publicityLabel}</Text>
                      </Pressable>
                      <Pressable onPress={() => setSheet('treasury')} style={styles.feeTile}>
                        <Text style={styles.feeTileLabel}>رسوم الطابع</Text>
                        <Text style={styles.feeTileValue}>{stampLabel}</Text>
                      </Pressable>
                      <Pressable onPress={() => setSheet('treasury')} style={styles.feeTile}>
                        <Text style={styles.feeTileLabel}>مصاريف إضافية</Text>
                        <Text style={styles.feeTileValue}>{otherExpensesLabel}</Text>
                      </Pressable>
                    </View>
                  </>
                ) : (
                  <View style={styles.calculationPending}>
                    <Text style={styles.calculationPendingTitle}>المبلغ بانتظار اكتمال البيانات</Text>
                    <Text style={styles.calculationPendingHint}>أدخل المطلوب أعلاه، وستظهر الأتعاب والرسوم هنا.</Text>
                  </View>
                )}
              </>
            )}

            {!variant && (
              <View style={styles.emptyState}>
                <View style={styles.emptyIcon}><Text style={styles.emptyIconText}>⌕</Text></View>
                <Text style={styles.emptyTitle}>ابدأ باختيار العملية</Text>
                <Text style={styles.emptyCopy}>تضم القائمة بنود التعريفة الرسمية وحالاتها الفرعية. سيظهر نموذج الحساب المناسب بعد الاختيار.</Text>
                <Text style={styles.emptyCount}>79 بنداً • 92 حالة فرعية</Text>
              </View>
            )}

            <View style={styles.bottomArea}>
              <View style={styles.totalPanel}>
                <View style={styles.totalCopy}>
                  <Text style={styles.totalLabel}>{totalStatusLabel}</Text>
                  <Text style={styles.totalHint}>{totalDescription}</Text>
                </View>
                <Text style={styles.totalValue}>{(calculatedSubtotal ?? partialSubtotal) === undefined ? '—' : formatDzd(calculatedSubtotal ?? partialSubtotal!)} <Text style={styles.totalCurrency}>دج</Text></Text>
              </View>
              <View style={styles.actions}>
                <Pressable
                  onPress={() => setSheet('treasury')}
                  disabled={!variant}
                  accessibilityRole="button"
                  accessibilityLabel="تفصيل حقوق التسجيل والإشهار والطابع والمصاريف الإضافية"
                  style={[styles.treasuryButton, !variant && styles.disabledButton]}
                >
                  <Text style={styles.buttonIcon}>＋</Text><Text style={styles.treasuryButtonText}>تفصيل الرسوم</Text>
                </Pressable>
                <Pressable onPress={() => setSheet('details')} disabled={!variant} accessibilityRole="button" style={[styles.detailsButton, !variant && styles.disabledButton]}>
                  <Text style={styles.detailsButtonText}>التفاصيل</Text>
                </Pressable>
                <Pressable onPress={reset} accessibilityRole="button" accessibilityLabel="مسح الحاسبة" style={styles.resetButton}><Text style={styles.resetIcon}>مسح</Text></Pressable>
              </View>
            </View>
          </View>
          <View style={styles.footer}><Text style={styles.footerMark}>◆</Text><Text style={styles.footerText}>الحسابات غير المحسومة لا تُعرض كقيمة نهائية</Text><Text style={styles.footerVersion}>V1</Text></View>
        </View>
      </KeyboardAvoidingView>

      <NativeSheet visible={sheet === 'picker'} onClose={() => setSheet(null)} title="اختر العملية" subtitle="اكتب اسم العملية أو رقم البند للعثور عليها">
        <View style={styles.searchWrap}>
          <TextInput value={search} onChangeText={setSearch} placeholder="مثال: بيع، إيجار، 76..." placeholderTextColor="#9AA5B0" style={styles.searchInput} returnKeyType="search" />
          {!!search && <Pressable onPress={() => setSearch('')} style={styles.clearSearch}><Text style={styles.clearSearchText}>×</Text></Pressable>}
        </View>
        <Text style={styles.resultCount}>{filteredVariants.length} نتيجة من أصل 92 حالة</Text>
        <FlatList
          data={filteredVariants}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          style={styles.variantList}
          initialNumToRender={18}
          renderItem={({ item }) => (
            <Pressable onPress={() => pickVariant(item.id)} accessibilityRole="button" style={[styles.variantOption, selectedId === item.id && styles.variantOptionSelected]}>
              <View style={styles.variantNumberTag}><Text style={styles.variantNumberText}>البند {item.itemNumber}</Text></View>
              <View style={styles.variantCopy}>
                <Text numberOfLines={2} style={styles.variantLabel}>{item.itemLabel}</Text>
                <Text numberOfLines={2} style={styles.variantMeta}>{item.label_ar !== item.itemLabel ? item.label_ar : item.itemCode} · {item.verification?.status === 'ambiguous' ? 'تحتاج طريقة حساب' : 'تعريفة محددة'} · {item.id}</Text>
              </View>
              {selectedId === item.id && <Text style={styles.selectedTick}>✓</Text>}
            </Pressable>
          )}
          ListEmptyComponent={<Text style={styles.noResults}>لا توجد نتائج مطابقة. جرّب رقماً أو كلمة أقصر.</Text>}
        />
      </NativeSheet>

      <NativeSheet visible={sheet === 'details'} onClose={() => setSheet(null)} title="تفاصيل الحساب" subtitle="ملخص المبالغ ثم طريقة احتساب الأتعاب">
        <ScrollView style={styles.detailsScroll} contentContainerStyle={styles.detailsContent} showsVerticalScrollIndicator={false}>
          {!!variant && <Text style={styles.detailOperation}>{variant.displayLabel}</Text>}
          <View style={styles.detailFinancialCard}>
            <Text style={styles.detailFinancialTitle}>الملخص المالي</Text>
            <View style={styles.detailFinancialRow}><Text style={styles.detailFinancialLabel}>أتعاب الموثق</Text><Text style={styles.detailFinancialValue}>{notaryFee === undefined ? '—' : `${formatDzd(notaryFee)} دج`}</Text></View>
            <View style={styles.detailFinancialRow}><Text style={styles.detailFinancialLabel}>TVA · 19%</Text><Text style={styles.detailFinancialValue}>{vat === undefined ? '—' : `${formatDzd(vat)} دج`}</Text></View>
            <View style={styles.detailFinancialRow}><Text style={styles.detailFinancialLabel}>حقوق التسجيل</Text><Text style={styles.detailFinancialValue}>{fiscalLineText(fiscalResult.registration.status, registrationValue, 'غير مدخلة')}</Text></View>
            <View style={styles.detailFinancialRow}><Text style={styles.detailFinancialLabel}>الإشهار العقاري</Text><Text style={styles.detailFinancialValue}>{fiscalLineText(fiscalResult.publicity.status, publicityValue, 'غير مدخل')}</Text></View>
            <View style={styles.detailFinancialRow}><Text style={styles.detailFinancialLabel}>رسوم الطابع</Text><Text style={styles.detailFinancialValue}>{stampValue === undefined ? 'غير مكتمل' : `${formatStampAmount(stampValue)} دج`}</Text></View>
            <Text style={styles.fiscalExplanation}>{stampResult.explanation}</Text>
            {notarialRegisterStamp && <Text style={styles.fiscalExplanation}>{registerStampResult.explanation}</Text>}
            <View style={styles.detailFinancialRow}><Text style={styles.detailFinancialLabel}>مصاريف إضافية (غير الطابع)</Text><Text style={styles.detailFinancialValue}>{asNumber(otherFee) === undefined ? 'غير مضافة' : `${formatDzd(asNumber(otherFee)!)} دج`}</Text></View>
            <View style={[styles.detailFinancialRow, styles.detailFinancialTotal]}><Text style={styles.detailFinancialTotalLabel}>الإجمالي</Text><Text style={styles.detailFinancialTotalValue}>{calculatedSubtotal === undefined ? ('جزئي: ' + (partialSubtotal === undefined ? '—' : formatDzd(partialSubtotal)) + ' دج') : `${formatDzd(calculatedSubtotal)} دج`}</Text></View>
          </View>
          <Text style={styles.vatBasisNote}>تقدير TVA هنا محسوب على أتعاب الموثق فقط؛ يجب تصنيف الحقوق والمبالغ المسترجعة والمصاريف وفق طبيعتها قبل اعتماد الوعاء الضريبي النهائي.</Text>
          {!!result?.warning && <View style={styles.warningBox}><Text style={styles.warningText}>{result.warning}</Text></View>}
          {!!result?.lines.length && result.lines.map((line, index) => (
            <View key={index} style={styles.detailLine}>
              <View style={styles.detailCopy}>
                <Text style={styles.detailLabel}>{line.label}</Text>
                <Text style={styles.detailText}>{line.detail}</Text>
              </View>
              {line.amount !== undefined && <Text style={styles.detailAmount}>{formatDzd(line.amount)} دج</Text>}
            </View>
          ))}
          {!!variant?.note_ar && <Text style={styles.sourceNote}>{variant.note_ar}</Text>}
          <Text style={styles.detailFootnote}>هذه التفاصيل للتعلّم ومراجعة خطوات الحساب. تأكد من صحة مدخلات العملية قبل اعتماد الإجمالي.</Text>
        </ScrollView>
      </NativeSheet>

      <NativeSheet visible={sheet === 'treasury'} onClose={() => setSheet(null)} title="تفصيل الحقوق والرسوم" subtitle="كل مبلغ في خانته المستقلة">
        <ScrollView style={styles.treasuryScroll} contentContainerStyle={styles.treasuryEditor} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.editorSection}>
            <Text style={styles.editorSectionTitle}>1. حقوق التسجيل</Text>
            <Pressable onPress={() => setSheet('fiscalPicker')} accessibilityRole="button" style={styles.scenarioSelect}>
              <View style={styles.scenarioSelectCopy}>
                <Text style={styles.scenarioSelectValue}>{selectedFiscalScenario?.label ?? 'إدخال يدوي'}</Text>
                <Text style={styles.scenarioSelectHint}>اختر نوع المعاملة لتحديد طريقة الحساب</Text>
              </View>
              <Text style={styles.scenarioSelectArrow}>تغيير ›</Text>
            </Pressable>
            {fiscalScenario !== 'manual' && fiscalResult.registration.status !== 'manual' && (
              <FieldInput
                label="الوعاء المعتمد لحقوق التسجيل"
                value={registrationBaseOverride}
                onChange={setRegistrationBaseOverride}
                placeholder={'افتراضياً: ' + String(formatFiscalAmount(defaultFiscalBase ?? 0)) + ' دج'}
              />
            )}
            {(fiscalScenario === 'manual' || fiscalResult.registration.status === 'manual') && !registrationNotApplicable && (
              <FieldInput label="مبلغ حق التسجيل بعد التصفية" value={registrationFee} onChange={setRegistrationFee} placeholder="أدخل المبلغ بالدينار" />
            )}
            <Pressable onPress={toggleRegistrationNotApplicable} style={styles.notApplicableToggle}>
              <Text style={styles.notApplicableText}>{registrationNotApplicable ? '✓ حق التسجيل لا ينطبق' : 'تحديد إعفاء/عدم استحقاق حق التسجيل'}</Text>
            </Pressable>
            <View style={styles.fiscalPreviewRow}>
              <Text style={styles.fiscalPreviewLabel}>حق التسجيل</Text>
              <Text style={styles.fiscalPreviewValue}>{registrationLabel}</Text>
            </View>
          </View>

          <View style={styles.editorSection}>
            <Text style={styles.editorSectionTitle}>2. الإشهار العقاري</Text>
            {fiscalScenario !== 'manual' && fiscalResult.publicity.status !== 'manual' && (
              <FieldInput
                label="الوعاء المعتمد للإشهار العقاري"
                value={publicityBaseOverride}
                onChange={setPublicityBaseOverride}
                placeholder={'افتراضياً: ' + String(formatFiscalAmount(defaultFiscalBase ?? 0)) + ' دج'}
              />
            )}
            {publicityBaseAdjusted && (
              <View style={styles.warningBox}>
                <Text style={styles.warningText}>تم اعتماد وعاء الإشهار بما لا يقل عن وعاء حقوق التسجيل، وفق القاعدة القانونية لحد الوعاء الأدنى.</Text>
              </View>
            )}
            {(fiscalScenario === 'manual' || fiscalResult.publicity.status === 'manual') && !publicityNotApplicable && (
              <FieldInput label="مبلغ الإشهار بعد التصفية" value={publicityFee} onChange={setPublicityFee} placeholder="أدخل المبلغ بالدينار" />
            )}
            <Pressable onPress={togglePublicityNotApplicable} style={styles.notApplicableToggle}>
              <Text style={styles.notApplicableText}>{publicityNotApplicable ? '✓ الإشهار العقاري لا ينطبق' : 'تحديد إعفاء/عدم استحقاق الإشهار العقاري'}</Text>
            </Pressable>
            {fiscalScenario === 'immovable_lease' && (
              <>
                <FieldInput label="مدة الإيجار بالسنوات" value={leaseDuration} onChange={setLeaseDuration} placeholder="عدد السنوات" />
                <Pressable onPress={() => setIjaraMuntahia((value) => !value)} style={styles.booleanOption}>
                  <View style={[styles.booleanBox, ijaraMuntahia && styles.booleanBoxSelected]}>{ijaraMuntahia ? <Text style={styles.booleanTick}>✓</Text> : null}</View>
                  <Text style={styles.booleanLabel}>إجارة منتهية بالتمليك</Text>
                </Pressable>
              </>
            )}
            <View style={styles.fiscalPreviewRow}>
              <Text style={styles.fiscalPreviewLabel}>الإشهار العقاري</Text>
              <Text style={styles.fiscalPreviewValue}>{publicityLabel}</Text>
            </View>
            <Text style={styles.fiscalExplanation}>{fiscalResult.note}</Text>
          </View>

          <View style={styles.editorSection}>
            <Text style={styles.editorSectionTitle}>3. رسوم الطابع</Text>
            <Pressable onPress={() => setSheet('stampPicker')} accessibilityRole="button" style={styles.scenarioSelect}>
              <View style={styles.scenarioSelectCopy}>
                <Text style={styles.scenarioSelectValue}>{selectedStampScenario?.label ?? 'إدخال يدوي'}</Text>
                <Text style={styles.scenarioSelectHint}>{selectedStampScenario?.hint ?? 'اختر نوع رسم الطابع'}</Text>
              </View>
              <Text style={styles.scenarioSelectArrow}>تغيير ›</Text>
            </Pressable>

            {stampScenario === 'official_document' && (
              <>
                <FieldInput label="عدد أوراق النسخ والمستخرجات الخاضعة للطابع الحجمي" value={stampSheets} onChange={setStampSheets} placeholder="عدد الأوراق الفعلية للنسخ والمستخرجات" />
                <Text style={styles.fieldLabel}>نوع الورق</Text>
                <View style={styles.paperOptions}>
                  {PAPER_OPTIONS.map((option) => (
                    <Pressable key={option.id} onPress={() => setStampPaper(option.id)} style={[styles.paperOption, stampPaper === option.id && styles.paperOptionSelected]}>
                      <Text style={[styles.paperOptionText, stampPaper === option.id && styles.paperOptionTextSelected]}>{option.label}</Text>
                      <Text style={[styles.paperOptionRate, stampPaper === option.id && styles.paperOptionTextSelected]}>{option.rate}</Text>
                    </Pressable>
                  ))}
                </View>
                <Pressable onPress={() => setStampReduction((value) => !value)} style={styles.booleanOption}>
                  <View style={[styles.booleanBox, stampReduction && styles.booleanBoxSelected]}>{stampReduction ? <Text style={styles.booleanTick}>✓</Text> : null}</View>
                  <Text style={styles.booleanLabel}>تتوفر شروط التخفيض للنصف وإلغاء الوجه غير المستعمل بإجراء مرخص</Text>
                </Pressable>
                <Pressable onPress={() => setNotarialRegisterStamp((value) => !value)} style={styles.booleanOption}>
                  <View style={[styles.booleanBox, notarialRegisterStamp && styles.booleanBoxSelected]}>{notarialRegisterStamp ? <Text style={styles.booleanTick}>✓</Text> : null}</View>
                  <Text style={styles.booleanLabel}>العقد التوثيقي غير معفى من التسجيل: طابع السجل الخاص 30 دج وفق المادة 61</Text>
                </Pressable>
                <Text style={styles.sectionFootnote}>هذا الرسم ثابت على السجل الخاص، ولا يدخل ضمن عدد أوراق النسخ والمستخرجات.</Text>

              </>
            )}

            {stampScenario === 'receipt_proportional' && (
              <FieldInput label="مبلغ السند أو المخالصة الخاضع للطابع" value={receiptAmount} onChange={setReceiptAmount} placeholder="أدخل المبلغ بالدينار" />
            )}
            {stampScenario === 'cheque_or_bank_transfer' && (
              <Pressable onPress={() => setChequeTransferConditionsMet((value) => !value)} style={styles.booleanOption}>
                <View style={[styles.booleanBox, chequeTransferConditionsMet && styles.booleanBoxSelected]}>{chequeTransferConditionsMet ? <Text style={styles.booleanTick}>✓</Text> : null}</View>
                <Text style={styles.booleanLabel}>تحققت من إدراج تاريخ الشيك ورقمه أو بيانات التحويل وتاريخ التنفيذ والجهات البنكية على السند</Text>
              </Pressable>
            )}
            {stampScenario === 'manual' && (
              <FieldInput label="مبلغ الطابع بعد التصفية" value={stampFee} onChange={setStampFee} placeholder="أدخل المبلغ بالدينار" />
            )}
            <View style={styles.fiscalPreviewRow}>
              <Text style={styles.fiscalPreviewLabel}>رسم الطابع</Text>
              <Text style={styles.fiscalPreviewValue}>{stampLabel}</Text>
            </View>
            <Text style={styles.fiscalExplanation}>{stampResult.explanation}</Text>
            {notarialRegisterStamp && <Text style={styles.fiscalExplanation}>{registerStampResult.explanation}</Text>}
            <Text style={styles.sectionFootnote}>الطابع الحجمي للعقد والنسخ يختلف عن طابع السجل الخاص وطابع المخالصات والإيصالات؛ لا تُدخل السجل الخاص ضمن عدد الأوراق أعلاه.</Text>
          </View>

          <View style={styles.editorSection}>
            <Text style={styles.editorSectionTitle}>4. مصاريف إضافية</Text>
            <FieldInput label="مصاريف غير جبائية وغير داخلة في الطابع" value={otherFee} onChange={setOtherFee} placeholder="نسخ، تنقل، استخراج وثائق، مصاريف أخرى…" />
            <Text style={styles.fiscalExplanation}>تُضاف هذه المصاريف كسطر مستقل في الإجمالي، ولا تُدمج مع رسوم الطابع أو حقوق التسجيل والإشهار.</Text>
          </View>

          <View style={styles.feeSummaryCompact}>
            <Text style={styles.feeSummaryTitle}>ملخص المبالغ</Text>
            <Text style={styles.feeSummaryLine}>حقوق التسجيل: {registrationLabel}</Text>
            <Text style={styles.feeSummaryLine}>الإشهار العقاري: {publicityLabel}</Text>
            <Text style={styles.feeSummaryLine}>رسوم الطابع: {stampLabel}</Text>
            <Text style={styles.feeSummaryLine}>مصاريف إضافية: {otherExpensesLabel}</Text>
            <Text style={styles.feeSummaryTotal}>{calculatedSubtotal === undefined ? ('المجموع الجزئي: ' + (partialSubtotal === undefined ? '—' : formatDzd(partialSubtotal)) + ' دج') : ('الإجمالي: ' + formatDzd(calculatedSubtotal) + ' دج')}</Text>
          </View>
          <Pressable onPress={() => setSheet(null)} style={styles.doneButton}><Text style={styles.doneButtonText}>حفظ والعودة إلى الحاسبة</Text></Pressable>
        </ScrollView>
      </NativeSheet>

      <NativeSheet visible={sheet === 'stampPicker'} onClose={() => setSheet('treasury')} title="نوع رسم الطابع" subtitle="اختر النوع المطابق للوثيقة أو السند">
        <FlatList
          data={STAMP_SCENARIOS}
          keyExtractor={(item) => item.id}
          style={styles.fiscalScenarioList}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => { changeStampScenario(item.id); setSheet('treasury'); }}
              accessibilityRole="button"
              style={[styles.fiscalScenarioOption, stampScenario === item.id && styles.fiscalScenarioOptionSelected]}
            >
              <View style={styles.scenarioRadio}>{stampScenario === item.id ? <View style={styles.scenarioRadioDot} /> : null}</View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={styles.fiscalScenarioOptionText}>{item.label}</Text>
                <Text style={styles.scenarioSelectHint}>{item.hint}</Text>
              </View>
            </Pressable>
          )}
        />
      </NativeSheet>

      <NativeSheet visible={sheet === 'fiscalPicker'} onClose={() => setSheet('treasury')} title="نوع المعاملة" subtitle="اختر المعاملة المطابقة للوثيقة">
        <FlatList
          data={FISCAL_SCENARIOS}
          keyExtractor={(item) => item.id}
          style={styles.fiscalScenarioList}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => { changeFiscalScenario(item.id); setSheet('treasury'); }}
              accessibilityRole="button"
              style={[styles.fiscalScenarioOption, fiscalScenario === item.id && styles.fiscalScenarioOptionSelected]}
            >
              <View style={styles.scenarioRadio}>{fiscalScenario === item.id ? <View style={styles.scenarioRadioDot} /> : null}</View>
              <Text style={styles.fiscalScenarioOptionText}>{item.label}</Text>
            </Pressable>
          )}
        />
      </NativeSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: C.bg },
  keyboardRoot: { flex: 1 },
  screen: { flex: 1, width: '100%', maxWidth: 540, alignSelf: 'center', paddingHorizontal: 17, paddingTop: 5, paddingBottom: 3 },
  screenCompact: { paddingHorizontal: 12, paddingTop: 2 },
  header: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: { width: 44, height: 44, borderRadius: 14, backgroundColor: C.navy, alignItems: 'center', justifyContent: 'center' },
  brandLetter: { color: C.gold, fontSize: 25, fontWeight: '800' },
  appTitle: { color: C.navy, fontSize: 19, fontWeight: '800', textAlign: 'right' },
  appSubtitle: { color: C.muted, fontSize: 11, marginTop: 2, textAlign: 'right' },
  offlinePill: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 11, paddingVertical: 8, borderRadius: 20, backgroundColor: '#E7EFEA' },
  offlineDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.green },
  offlineText: { color: C.green, fontSize: 10, fontWeight: '700' },
  card: { flex: 1, minHeight: 0, padding: 13, borderRadius: 22, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  cardCompact: { padding: 12 },
  selectBlock: { marginBottom: 8 },
  fieldLabel: { color: '#35485C', fontSize: 12, fontWeight: '700', textAlign: 'right' },
  selectButton: { minHeight: 54, borderWidth: 1, borderColor: '#D7DFE6', borderRadius: 13, paddingHorizontal: 13, marginTop: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 9, backgroundColor: '#FBFCFD' },
  selectText: { flex: 1, color: C.ink, textAlign: 'right', fontSize: 14, fontWeight: '700' },
  selectedOperationCopy: { flex: 1, gap: 4 },
  selectedOperationMeta: { color: C.muted, fontSize: 10, textAlign: 'right' },
  calculationPending: { borderRadius: 12, backgroundColor: '#F7F9FA', paddingHorizontal: 13, paddingVertical: 12, marginTop: 8 },
  calculationPendingTitle: { color: C.navy2, fontSize: 12, fontWeight: '800', textAlign: 'right' },
  calculationPendingHint: { color: C.muted, fontSize: 10, lineHeight: 16, textAlign: 'right', marginTop: 3 },

  placeholderText: { color: '#A0AAB4', fontWeight: '500' },
  chevron: { color: '#82909D', fontSize: 21, marginTop: -6 },
  inputGroup: { marginBottom: 10 },
  inputBox: { height: 50, borderWidth: 1, borderColor: '#D7DFE6', borderRadius: 12, marginTop: 6, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', backgroundColor: '#FBFCFD' },
  valueInput: { flex: 1, padding: 0, color: C.navy, fontSize: 21, fontWeight: '700', writingDirection: 'ltr' },
  currency: { color: C.muted, fontSize: 12, marginLeft: 8 },
  optionalBaseToggle: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 0, marginBottom: 6, paddingVertical: 7 },
  optionalBaseText: { color: C.navy2, fontSize: 11, fontWeight: '600' },
  optionalBaseIcon: { color: C.gold, fontSize: 14, fontWeight: '800' },
  formRow: { marginBottom: 10 },
  formOptions: { flexDirection: 'row', gap: 7, marginTop: 5 },
  formChip: { minHeight: 44, paddingHorizontal: 13, paddingVertical: 10, borderWidth: 1, borderColor: C.line, borderRadius: 10, justifyContent: 'center' },
  formChipSelected: { backgroundColor: '#EEF2F6', borderColor: C.navy2 },
  formChipText: { color: '#718091', fontSize: 11, fontWeight: '600' },
  formChipTextSelected: { color: C.navy, fontWeight: '800' },
  choiceBlock: { marginTop: 1, marginBottom: 5 },
  choiceTitle: { color: C.amber, fontSize: 11, fontWeight: '700', textAlign: 'right', marginBottom: 7 },
  choiceRow: { flexDirection: 'row', gap: 6 },
  choiceChip: { minHeight: 44, borderWidth: 1, borderColor: '#E6DCC9', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, justifyContent: 'center', backgroundColor: '#FBF9F5' },
  choiceChipSelected: { borderColor: C.gold, backgroundColor: '#F4EEDF' },
  choiceText: { color: '#80663E', fontSize: 11, textAlign: 'center', fontWeight: '600' },
  choiceTextSelected: { color: '#5E4829', fontWeight: '800' },
  warningBox: { padding: 12, borderRadius: 11, backgroundColor: '#FBF5EA', marginVertical: 6 },
  warningText: { color: '#82643B', fontSize: 11, lineHeight: 19, textAlign: 'right' },
  summaryHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 7, marginBottom: 5 },
  summaryTitle: { color: C.ink, fontSize: 14, fontWeight: '800' },
  readyBadge: { backgroundColor: '#E9F1EC', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 12 },
  readyBadgeText: { color: C.green, fontSize: 10, fontWeight: '700' },
  pendingBadge: { backgroundColor: '#F6F0E6', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 12 },
  pendingBadgeText: { color: C.amber, fontSize: 10, fontWeight: '700' },
  feeRows: { flexGrow: 0 },
  feeGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 6 },
  feeTile: { width: '31.8%', minHeight: 49, borderWidth: 1, borderColor: '#E8EDF1', borderRadius: 10, paddingHorizontal: 7, paddingVertical: 6, backgroundColor: '#FAFBFC', justifyContent: 'center', gap: 3 },
  feeTileLabel: { color: '#72808D', textAlign: 'right', fontSize: 9, fontWeight: '700' },
  feeTileValue: { color: C.navy, textAlign: 'right', fontSize: 10, fontWeight: '900' },
  feeNameBlock: { flex: 1, gap: 2 },
  feeSubName: { color: '#929DA8', fontSize: 10, textAlign: 'right' },
  searchWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 9 },
  clearSearch: { width: 44, height: 44, borderRadius: 11, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  clearSearchText: { color: C.muted, fontSize: 24, lineHeight: 27 },
  resultCount: { color: C.muted, fontSize: 10, textAlign: 'right', marginBottom: 5 },
  variantNumberTag: { minWidth: 62, paddingHorizontal: 7, paddingVertical: 6, borderRadius: 9, backgroundColor: '#EDF1F4', alignItems: 'center', justifyContent: 'center' },
  variantNumberText: { color: C.navy2, fontSize: 10, fontWeight: '800' },
  detailFinancialCard: { backgroundColor: '#F7F9FA', borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 13, marginBottom: 14 },
  detailFinancialTitle: { color: C.navy, fontSize: 13, fontWeight: '800', textAlign: 'right', marginBottom: 7 },
  detailFinancialRow: { minHeight: 34, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#E8EDF0', gap: 8 },
  detailFinancialLabel: { color: C.muted, fontSize: 11, textAlign: 'right' },
  detailFinancialValue: { color: C.ink, fontSize: 11, fontWeight: '700' },
  detailFinancialTotal: { minHeight: 42, borderBottomWidth: 0, marginTop: 3 },
  detailFinancialTotalLabel: { color: C.navy, fontSize: 12, fontWeight: '800' },
  detailFinancialTotalValue: { color: C.navy, fontSize: 14, fontWeight: '900' },
  scenarioSelect: { minHeight: 58, borderWidth: 1, borderColor: '#D7DFE6', backgroundColor: '#FBFCFD', borderRadius: 12, paddingHorizontal: 13, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  scenarioSelectCopy: { flex: 1, gap: 3 },
  scenarioSelectValue: { color: C.navy, fontSize: 13, fontWeight: '800', textAlign: 'right' },
  scenarioSelectHint: { color: C.muted, fontSize: 10, textAlign: 'right' },
  scenarioSelectArrow: { color: C.gold, fontSize: 11, fontWeight: '800' },
  fiscalScenarioList: { flexGrow: 0, maxHeight: '82%' },
  fiscalScenarioOption: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderBottomColor: C.line, paddingVertical: 10, paddingHorizontal: 5 },
  fiscalScenarioOptionSelected: { backgroundColor: '#F7F1E6' },
  fiscalScenarioOptionText: { flex: 1, color: C.navy2, fontSize: 13, fontWeight: '700', textAlign: 'right' },
  scenarioRadio: { width: 21, height: 21, borderRadius: 11, borderWidth: 1.5, borderColor: '#B9C4CD', alignItems: 'center', justifyContent: 'center' },
  scenarioRadioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: C.gold },

  feeRow: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#F0F2F4', gap: 8, paddingVertical: 4 },
  feeName: { flex: 1, textAlign: 'right', color: '#526476', fontSize: 12, fontWeight: '600' },
  feeValue: { color: '#34495E', fontSize: 12, fontWeight: '800', textAlign: 'left' },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22 },
  emptyIcon: { width: 52, height: 52, borderRadius: 17, backgroundColor: '#EEF2F5', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  emptyIconText: { color: C.navy2, fontSize: 28 },
  emptyTitle: { color: C.navy, fontSize: 17, fontWeight: '800', marginBottom: 7 },
  emptyCopy: { color: C.muted, fontSize: 12, lineHeight: 20, textAlign: 'center' },
  emptyCount: { color: C.gold, fontSize: 11, fontWeight: '700', marginTop: 12 },
  bottomArea: { marginTop: 'auto' },
  totalPanel: { minHeight: 80, backgroundColor: C.navy, borderRadius: 16, paddingHorizontal: 15, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  totalCopy: { flex: 1 },
  totalLabel: { color: C.white, fontSize: 14, fontWeight: '800', textAlign: 'right' },
  totalHint: { color: '#C0CAD4', fontSize: 10, marginTop: 4, textAlign: 'right' },
  totalValue: { color: C.white, fontSize: 26, fontWeight: '800' },
  totalCurrency: { color: '#DEC69D', fontSize: 10, fontWeight: '700' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  treasuryButton: { flex: 1, height: 48, borderRadius: 11, borderWidth: 1, borderColor: '#DDE4E9', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, backgroundColor: '#FBFCFD' },
  treasuryButtonText: { color: C.navy2, fontSize: 12, fontWeight: '700' },
  buttonIcon: { color: C.gold, fontSize: 19, fontWeight: '700' },
  detailsButton: { width: 82, height: 48, borderRadius: 11, borderWidth: 1, borderColor: '#DDE4E9', alignItems: 'center', justifyContent: 'center', backgroundColor: C.white },
  detailsButtonText: { color: C.navy2, fontSize: 12, fontWeight: '700' },
  resetButton: { width: 58, height: 48, borderRadius: 11, borderWidth: 1, borderColor: '#DDE4E9', backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  resetIcon: { color: '#657587', fontSize: 12, fontWeight: '700' },
  disabledButton: { opacity: 0.35 },
  footer: { height: 28, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  footerMark: { color: '#A0AAB4', fontSize: 8 },
  footerText: { color: '#909BA6', fontSize: 10 },
  footerVersion: { color: '#AAB2BA', fontSize: 9, marginLeft: 4 },
  modalBackdrop: { flex: 1, backgroundColor: '#0B1B2BCC', justifyContent: 'flex-end' },
  sheet: { width: '100%', maxHeight: '93%', backgroundColor: C.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 18, paddingTop: 18, paddingBottom: 14 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sheetHeadText: { flex: 1 },
  sheetTitle: { color: C.navy, fontSize: 19, fontWeight: '800', textAlign: 'right' },
  sheetSubtitle: { color: C.muted, fontSize: 12, marginTop: 4, textAlign: 'right' },
  closeButton: { width: 44, height: 44, borderRadius: 12, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center', marginLeft: 12 },
  closeButtonText: { color: '#5D6A77', fontSize: 23, lineHeight: 26 },
  searchInput: { height: 50, flex: 1, borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 14, textAlign: 'right', color: C.ink, fontSize: 14, marginBottom: 0, backgroundColor: '#FBFCFD' },
  variantList: { flexGrow: 0, maxHeight: '76%' },
  variantOption: { minHeight: 70, borderBottomWidth: 1, borderBottomColor: '#EFF1F3', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, gap: 10 },
  variantOptionSelected: { backgroundColor: '#F6F8FA' },
  variantCopy: { flex: 1 },
  variantLabel: { color: C.ink, fontSize: 13, textAlign: 'right', fontWeight: '700', lineHeight: 19 },
  variantMeta: { color: C.muted, fontSize: 10, textAlign: 'right', marginTop: 4, lineHeight: 15 },
  selectedTick: { color: C.green, fontSize: 17, fontWeight: '800' },
  noResults: { color: C.muted, fontSize: 13, textAlign: 'center', padding: 30, lineHeight: 22 },
  modalFootnote: { color: C.muted, fontSize: 10, textAlign: 'right', paddingTop: 9 },
  detailsScroll: { maxHeight: '82%' },
  detailsContent: { paddingBottom: 8 },
  detailOperation: { color: C.navy, fontSize: 13, fontWeight: '800', textAlign: 'right', marginBottom: 10 },
  detailLine: { borderBottomWidth: 1, borderBottomColor: C.line, paddingVertical: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  detailCopy: { flex: 1 },
  detailLabel: { color: C.ink, fontSize: 12, fontWeight: '800', textAlign: 'right' },
  detailText: { color: C.muted, fontSize: 11, textAlign: 'right', lineHeight: 18, marginTop: 4 },
  detailAmount: { color: C.navy, fontSize: 12, fontWeight: '800' },
  sourceNote: { color: C.amber, fontSize: 11, lineHeight: 19, textAlign: 'right', marginTop: 12 },

  detailFootnote: { color: '#8A96A2', fontSize: 10, lineHeight: 18, textAlign: 'right', marginTop: 14 },
  vatBasisNote: { color: '#7A674B', backgroundColor: '#FBF7EF', borderRadius: 10, paddingHorizontal: 11, paddingVertical: 9, fontSize: 10, lineHeight: 17, textAlign: 'right', marginBottom: 11 },

  treasuryScroll: { flexGrow: 1, maxHeight: '84%' },
  treasuryEditor: { gap: 9, paddingBottom: 10 },
  editorSection: { borderWidth: 1, borderColor: C.line, borderRadius: 13, padding: 11, gap: 8, backgroundColor: '#FCFDFE' },
  editorSectionTitle: { color: C.navy, fontSize: 13, fontWeight: '900', textAlign: 'right' },
  notApplicableToggle: { alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 7, borderRadius: 8, backgroundColor: '#F2F5F7' },
  notApplicableText: { color: C.navy2, fontSize: 10, fontWeight: '700' },
  paperOptions: { flexDirection: 'row', gap: 6, marginTop: 5 },
  paperOption: { flex: 1, minHeight: 53, borderRadius: 9, borderWidth: 1, borderColor: C.line, padding: 7, alignItems: 'center', justifyContent: 'center', gap: 3, backgroundColor: '#FBFCFD' },
  paperOptionSelected: { backgroundColor: '#EEF2F6', borderColor: C.navy2 },
  paperOptionText: { color: C.navy2, fontSize: 10, fontWeight: '800' },
  paperOptionTextSelected: { color: C.navy, fontWeight: '900' },
  paperOptionRate: { color: C.muted, fontSize: 9 },
  feeSummaryCompact: { padding: 12, backgroundColor: '#F5F7F9', borderRadius: 11, gap: 5 },
  feeSummaryTitle: { color: C.navy, fontSize: 12, fontWeight: '900', textAlign: 'right' },
  feeSummaryLine: { color: C.muted, fontSize: 11, textAlign: 'right' },
  feeSummaryTotal: { color: C.navy, fontSize: 13, fontWeight: '900', textAlign: 'right', marginTop: 3 },
  sectionFootnote: { color: C.muted, fontSize: 10, lineHeight: 16, textAlign: 'right' },
  booleanOption: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingVertical: 7 },
  booleanBox: { width: 18, height: 18, borderRadius: 5, borderWidth: 1, borderColor: '#C7D0D8', alignItems: 'center', justifyContent: 'center' },
  booleanBoxSelected: { backgroundColor: C.navy, borderColor: C.navy },
  booleanTick: { color: C.white, fontSize: 12, fontWeight: '800' },
  booleanLabel: { color: C.navy2, fontSize: 12, fontWeight: '600' },
  fiscalPreview: { borderWidth: 1, borderColor: C.line, borderRadius: 11, padding: 10, marginBottom: 6, backgroundColor: C.soft },
  fiscalPreviewTitle: { color: C.navy, fontSize: 12, fontWeight: '800', marginBottom: 7, textAlign: 'right' },
  fiscalPreviewRow: { minHeight: 27, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: C.line },
  fiscalPreviewLabel: { color: C.muted, fontSize: 11 },
  fiscalPreviewValue: { color: C.ink, fontSize: 11, fontWeight: '800' },
  fiscalExplanation: { color: C.muted, fontSize: 11, lineHeight: 18, textAlign: 'right', marginTop: 8 },
  doneButton: { height: 50, borderRadius: 12, backgroundColor: C.navy, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  doneButtonText: { color: C.white, fontSize: 13, fontWeight: '800' },
});
