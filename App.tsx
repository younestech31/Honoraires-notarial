import React, { useMemo, useState } from 'react';
import {
  FlatList, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView,
  SafeAreaView, StatusBar, StyleSheet, Text, TextInput, View, useWindowDimensions
} from 'react-native';
import {
  BracketMode, DocumentForm, EvaluationInput, EvaluationResult, MinimumMode,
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
type Sheet = 'picker' | 'details' | 'treasury' | 'fiscalPicker' | null;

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
  return normalized ? Number(normalized) : undefined;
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
  const [minimumMode, setMinimumMode] = useState<MinimumMode | undefined>();
  const [search, setSearch] = useState('');
  const [sheet, setSheet] = useState<Sheet>(null);
  const [registrationFee, setRegistrationFee] = useState('');
  const [publicityFee, setPublicityFee] = useState('');
  const [stampFee, setStampFee] = useState('');
  const [otherFee, setOtherFee] = useState('');
  const [fiscalScenario, setFiscalScenario] = useState<FiscalScenario>('manual');
  const [fiscalBaseOverride, setFiscalBaseOverride] = useState('');
  const [leaseDuration, setLeaseDuration] = useState('');
  const [ijaraMuntahia, setIjaraMuntahia] = useState(false);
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
    minimumMode,
  };
  const result: EvaluationResult | undefined = useMemo(
    () => variant ? evaluateTariff(variant, input) : undefined,
    [variant, amount, registrationBase, form, units, minutes, bracketMode, minimumMode]
  );

  const ready = result?.status === 'ready' && result.amount !== undefined;
  const notaryFee = ready ? result.amount! : undefined;
  const vat = notaryFee === undefined ? undefined : Number((notaryFee * 0.19).toFixed(4));

  const defaultFiscalBase = Math.max(asNumber(amount) ?? 0, asNumber(registrationBase) ?? 0);
  const fiscalBase = asNumber(fiscalBaseOverride)
    ?? (fiscalScenario === 'immovable_lease' ? undefined : defaultFiscalBase || undefined);
  const fiscalResult = useMemo(() => evaluateFiscalFees({
    scenario: fiscalScenario,
    taxableBase: fiscalBase,
    leaseDurationYears: asNumber(leaseDuration),
    ijaraMuntahiaBitamlik: ijaraMuntahia,
  }), [fiscalScenario, fiscalBase, leaseDuration, ijaraMuntahia]);

  const registrationValue = fiscalResult.registration.amount ?? asNumber(registrationFee);
  const publicityValue = fiscalResult.publicity.amount ?? asNumber(publicityFee);

  const missingFiscalInput = fiscalScenario !== 'manual' && (
    (['needs-input', 'needs-choice'].includes(fiscalResult.registration.status) && registrationValue === undefined)
    || (['needs-input', 'needs-choice'].includes(fiscalResult.publicity.status) && publicityValue === undefined)
    || (fiscalResult.registration.status === 'manual' && registrationValue === undefined)
    || (fiscalResult.publicity.status === 'manual' && publicityValue === undefined)
  );

  const manualTotal = (registrationValue ?? 0) + (publicityValue ?? 0)
    + (asNumber(stampFee) ?? 0) + (asNumber(otherFee) ?? 0);
  const calculatedSubtotal = notaryFee === undefined || missingFiscalInput
    ? undefined
    : notaryFee + (vat ?? 0) + manualTotal;

  const missingInputs = result?.missingInputs ?? [];
  const needsForm = uiFields.includes('documentForm') || missingInputs.includes('documentForm');
  const needsAmount = uiFields.includes('actValue');
  const needsUnits = uiFields.includes('unitCount');
  const needsMinutes = uiFields.includes('durationMinutes');
  const choices = result?.choices ?? [];
  const modeChoices = choices.filter((choice) => choice.id === 'cumulative' || choice.id === 'whole_by_range');
  const minimumChoices = choices.filter((choice) => choice.id === 'perceived_slice' || choice.id === 'full_first_bracket');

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
    setMinimumMode(undefined);
    setAmount('');
    setRegistrationBase('');
    setShowRegistrationBase(false);
    setForm(undefined);
    setUnits('');
    setMinutes('');
    setFiscalScenario('manual');
    setFiscalBaseOverride('');
    setRegistrationFee('');
    setPublicityFee('');
    setStampFee('');
    setOtherFee('');
    setLeaseDuration('');
    setIjaraMuntahia(false);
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
    setMinimumMode(undefined);
    setRegistrationFee('');
    setPublicityFee('');
    setStampFee('');
    setOtherFee('');
    setFiscalScenario('manual');
    setFiscalBaseOverride('');
    setLeaseDuration('');
    setIjaraMuntahia(false);
  };

  const chooseCalculation = (id: string) => {
    if (id === 'cumulative' || id === 'whole_by_range') setBracketMode(id);
    if (id === 'perceived_slice' || id === 'full_first_bracket') setMinimumMode(id);
  };

  const treasuryEntered = manualTotal > 0;
  const selectedFiscalScenario = FISCAL_SCENARIOS.find((option) => option.id === fiscalScenario);
  const additionalFeesLabel = missingFiscalInput
    ? 'يلزم استكمال الإدخال'
    : treasuryEntered
      ? `${formatDzd(manualTotal)} دج`
      : fiscalScenario === 'manual'
        ? 'لم تُضف بعد'
        : 'لا توجد مبالغ إضافية';
  const totalDescription = !ready
    ? 'أكمل البيانات المطلوبة'
    : result?.warning
      ? 'راجع طريقة الحساب قبل الاعتماد'
      : missingFiscalInput
        ? 'استكمل الرسوم أو الوعاء'
        : fiscalScenario !== 'manual'
          ? 'يشمل الرسوم المحددة للعملية'
          : treasuryEntered
            ? 'يشمل الرسوم التي أدخلتها'
            : 'لم تُضف الرسوم الإضافية بعد';

  const changeFiscalScenario = (next: FiscalScenario) => {
    setFiscalScenario(next);
    setFiscalBaseOverride('');
    setRegistrationFee('');
    setPublicityFee('');
    setLeaseDuration('');
    setIjaraMuntahia(false);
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
              <Pressable onPress={() => { Keyboard.dismiss(); setSheet('picker'); }} style={styles.selectButton}>
                <Text numberOfLines={2} style={[styles.selectText, !variant && styles.placeholderText]}>
                  {variant ? variant.displayLabel : 'اختر العملية من التعريفة'}
                </Text>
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
                {needsUnits && <FieldInput label="عدد وحدات العمل" value={units} onChange={setUnits} placeholder="عدد الوحدات" />}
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

                {!!result && minimumChoices.length > 0 && (
                  <View style={styles.choiceBlock}>
                    <Text style={styles.choiceTitle}>طريقة الحد الأدنى النسبي غير محسومة:</Text>
                    <View style={styles.choiceColumn}>
                      {minimumChoices.map((choice) => (
                        <Pressable key={choice.id} onPress={() => chooseCalculation(choice.id)} style={[styles.choiceChip, minimumMode === choice.id && styles.choiceChipSelected]}>
                          <Text style={[styles.choiceText, minimumMode === choice.id && styles.choiceTextSelected]}>{choice.label}</Text>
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

                <View style={styles.summaryHeader}>
                  <Text style={styles.summaryTitle}>ملخص المبلغ</Text>
                  {ready
                    ? <View style={result?.warning ? styles.pendingBadge : styles.readyBadge}>
                        <Text style={result?.warning ? styles.pendingBadgeText : styles.readyBadgeText}>
                          {result?.warning ? 'نتيجة مشروطة' : 'تم الحساب'}
                        </Text>
                      </View>
                    : <View style={styles.pendingBadge}><Text style={styles.pendingBadgeText}>يتطلب استكمالاً</Text></View>}
                </View>
                <View style={styles.feeRows}>
                  <View style={styles.feeRow}>
                    <View style={styles.feeNameBlock}>
                      <Text style={styles.feeName}>أتعاب الموثق</Text>
                      <Text style={styles.feeSubName}>قبل الرسم على القيمة المضافة</Text>
                    </View>
                    <Text style={styles.feeValue}>{notaryFee === undefined ? '—' : `${formatDzd(notaryFee)} دج`}</Text>
                  </View>
                  <View style={styles.feeRow}>
                    <View style={styles.feeNameBlock}>
                      <Text style={styles.feeName}>الرسم على القيمة المضافة</Text>
                      <Text style={styles.feeSubName}>TVA · 19%</Text>
                    </View>
                    <Text style={styles.feeValue}>{vat === undefined ? '—' : `${formatDzd(vat)} دج`}</Text>
                  </View>
                  <Pressable onPress={() => setSheet('treasury')} style={styles.feeRow}>
                    <View style={styles.feeNameBlock}>
                      <Text style={styles.feeName}>حقوق التسجيل والإشهار والمصاريف</Text>
                      <Text style={styles.feeSubName}>اضغط لتعديل الرسوم الإضافية</Text>
                    </View>
                    <Text style={styles.feeValue}>{additionalFeesLabel}</Text>
                  </Pressable>
                </View>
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
                  <Text style={styles.totalLabel}>{ready ? 'المجموع الحالي' : 'الإجمالي'}</Text>
                  <Text style={styles.totalHint}>{totalDescription}</Text>
                </View>
                <Text style={styles.totalValue}>{calculatedSubtotal === undefined ? '—' : formatDzd(calculatedSubtotal)} <Text style={styles.totalCurrency}>دج</Text></Text>
              </View>
              <View style={styles.actions}>
                <Pressable
                  onPress={() => setSheet('treasury')}
                  disabled={!variant}
                  accessibilityRole="button"
                  accessibilityLabel="إضافة رسوم التسجيل والإشهار والطابع والمصاريف"
                  style={[styles.treasuryButton, !variant && styles.disabledButton]}
                >
                  <Text style={styles.buttonIcon}>＋</Text><Text style={styles.treasuryButtonText}>الرسوم الإضافية</Text>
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
            <View style={styles.detailFinancialRow}><Text style={styles.detailFinancialLabel}>رسوم الطابع</Text><Text style={styles.detailFinancialValue}>{asNumber(stampFee) === undefined ? 'غير مدخلة' : `${formatDzd(asNumber(stampFee)!)} دج`}</Text></View>
            <View style={styles.detailFinancialRow}><Text style={styles.detailFinancialLabel}>مصاريف أخرى</Text><Text style={styles.detailFinancialValue}>{asNumber(otherFee) === undefined ? 'غير مدخلة' : `${formatDzd(asNumber(otherFee)!)} دج`}</Text></View>
            <View style={[styles.detailFinancialRow, styles.detailFinancialTotal]}><Text style={styles.detailFinancialTotalLabel}>الإجمالي</Text><Text style={styles.detailFinancialTotalValue}>{calculatedSubtotal === undefined ? 'غير مكتمل' : `${formatDzd(calculatedSubtotal)} دج`}</Text></View>
          </View>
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

      <NativeSheet visible={sheet === 'treasury'} onClose={() => setSheet(null)} title="الرسوم الإضافية" subtitle="أدخل حقوق الخزينة والطابع والمصاريف">
        <ScrollView style={styles.treasuryScroll} contentContainerStyle={styles.treasuryEditor} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={styles.fieldLabel}>نوع المعاملة</Text>
          <Pressable onPress={() => setSheet('fiscalPicker')} accessibilityRole="button" style={styles.scenarioSelect}>
            <View style={styles.scenarioSelectCopy}>
              <Text style={styles.scenarioSelectValue}>{selectedFiscalScenario?.label ?? 'إدخال يدوي'}</Text>
              <Text style={styles.scenarioSelectHint}>اضغط لاختيار نوع آخر</Text>
            </View>
            <Text style={styles.scenarioSelectArrow}>تغيير  ›</Text>
          </Pressable>

          {fiscalScenario !== 'manual' && fiscalScenario !== 'immovable_promise_resiliation' && fiscalScenario !== 'mortgage_inscription' && (
            <FieldInput
              label={fiscalScenario === 'immovable_lease' ? 'مجموع الإيجارات المتبقية لكامل المدة' : 'الوعاء الخاضع للرسوم بعد استبعاد أي حصة معفاة'}
              value={fiscalBaseOverride}
              onChange={setFiscalBaseOverride}
              placeholder={fiscalScenario === 'immovable_lease' ? 'أدخل مجموع الإيجارات' : `تلقائياً: ${formatFiscalAmount(defaultFiscalBase)} دج`}
            />
          )}

          {fiscalScenario === 'immovable_lease' && (
            <>
              <FieldInput label="مدة الإيجار بالسنوات" value={leaseDuration} onChange={setLeaseDuration} placeholder="عدد السنوات" />
              <Pressable onPress={() => setIjaraMuntahia((value) => !value)} style={styles.booleanOption}>
                <View style={[styles.booleanBox, ijaraMuntahia && styles.booleanBoxSelected]}>{ijaraMuntahia ? <Text style={styles.booleanTick}>✓</Text> : null}</View>
                <Text style={styles.booleanLabel}>إيجار منتهٍ بالتمليك (Ijara Mountahia Bitamlik)</Text>
              </Pressable>
            </>
          )}

          {fiscalScenario !== 'manual' && (
            <View style={styles.fiscalPreview}>
              <Text style={styles.fiscalPreviewTitle}>الرسوم الناتجة عن السيناريو</Text>
              <View style={styles.fiscalPreviewRow}>
                <Text style={styles.fiscalPreviewLabel}>حقوق التسجيل</Text>
                <Text style={styles.fiscalPreviewValue}>{fiscalLineText(fiscalResult.registration.status, registrationValue, 'إدخال يدوي مطلوب')}</Text>
              </View>
              <View style={styles.fiscalPreviewRow}>
                <Text style={styles.fiscalPreviewLabel}>الإشهار العقاري</Text>
                <Text style={styles.fiscalPreviewValue}>{fiscalLineText(fiscalResult.publicity.status, publicityValue, 'إدخال يدوي مطلوب')}</Text>
              </View>
              <Text style={styles.fiscalExplanation}>{fiscalResult.note}</Text>
              {fiscalResult.registration.status === 'manual' && (
                <FieldInput label="حق التسجيل (إدخال يدوي)" value={registrationFee} onChange={setRegistrationFee} placeholder="المبلغ بالدينار" />
              )}
              {fiscalResult.publicity.status === 'manual' && (
                <FieldInput label="الإشهار العقاري (إدخال يدوي)" value={publicityFee} onChange={setPublicityFee} placeholder="المبلغ بالدينار" />
              )}
              {(fiscalResult.registration.status === 'needs-input' || fiscalResult.publicity.status === 'needs-input' || fiscalResult.registration.status === 'needs-choice' || fiscalResult.publicity.status === 'needs-choice') && (
                <View style={styles.warningBox}><Text style={styles.warningText}>لم يكتمل الحساب بعد. أدخل الوعاء أو أجب عن الاختيار المطلوب قبل اعتماد المجموع.</Text></View>
              )}
            </View>
          )}

          {fiscalScenario === 'manual' && (
            <>
              <FieldInput label="حقوق التسجيل" value={registrationFee} onChange={setRegistrationFee} placeholder="المبلغ بالدينار" />
              <FieldInput label="الإشهار العقاري" value={publicityFee} onChange={setPublicityFee} placeholder="المبلغ بالدينار" />
            </>
          )}
          <FieldInput label="رسوم الطابع" value={stampFee} onChange={setStampFee} placeholder="المبلغ بالدينار" />
          <FieldInput label="مصاريف أخرى" value={otherFee} onChange={setOtherFee} placeholder="المبلغ بالدينار" />
          <View style={styles.warningBox}><Text style={styles.warningText}>رسوم الطابع والمصاريف الإضافية تبقى يدوية إلى حين تدقيق تعريفتها حسب نوع الوثيقة. تأكد من اختيار السيناريو والوعاء الصحيحين، واحتسب الإعفاءات قبل إدخال الوعاء الخاضع.</Text></View>
          <Pressable onPress={() => setSheet(null)} style={styles.doneButton}><Text style={styles.doneButtonText}>حفظ والعودة إلى الحاسبة</Text></Pressable>
        </ScrollView>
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
  header: { minHeight: 66, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: { width: 39, height: 39, borderRadius: 12, backgroundColor: C.navy, alignItems: 'center', justifyContent: 'center' },
  brandLetter: { color: C.gold, fontSize: 22, fontWeight: '800' },
  appTitle: { color: C.navy, fontSize: 17, fontWeight: '800', textAlign: 'right' },
  appSubtitle: { color: C.muted, fontSize: 9, marginTop: 1, textAlign: 'right' },
  offlinePill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 20, backgroundColor: '#E7EFEA' },
  offlineDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.green },
  offlineText: { color: C.green, fontSize: 9, fontWeight: '700' },
  card: { flex: 1, minHeight: 0, padding: 15, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  cardCompact: { padding: 11 },
  selectBlock: { marginBottom: 10 },
  fieldLabel: { color: '#35485C', fontSize: 11, fontWeight: '700', textAlign: 'right' },
  selectButton: { minHeight: 46, borderWidth: 1, borderColor: '#DEE4E9', borderRadius: 11, paddingHorizontal: 11, marginTop: 5, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  selectText: { flex: 1, color: C.ink, textAlign: 'right', fontSize: 12, fontWeight: '600' },
  placeholderText: { color: '#A0AAB4', fontWeight: '500' },
  chevron: { color: '#82909D', fontSize: 21, marginTop: -6 },
  inputGroup: { marginBottom: 8 },
  inputBox: { height: 42, borderWidth: 1, borderColor: '#DEE4E9', borderRadius: 10, marginTop: 5, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center' },
  valueInput: { flex: 1, padding: 0, color: C.navy, fontSize: 18, fontWeight: '700', writingDirection: 'ltr' },
  currency: { color: C.muted, fontSize: 11, marginLeft: 7 },
  optionalBaseToggle: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: -2, marginBottom: 6, paddingVertical: 2 },
  optionalBaseText: { color: C.navy2, fontSize: 9, fontWeight: '600' },
  optionalBaseIcon: { color: C.gold, fontSize: 14, fontWeight: '800' },
  formRow: { marginBottom: 8 },
  formOptions: { flexDirection: 'row', gap: 7, marginTop: 5 },
  formChip: { paddingHorizontal: 9, paddingVertical: 7, borderWidth: 1, borderColor: C.line, borderRadius: 9 },
  formChipSelected: { backgroundColor: '#EEF2F6', borderColor: C.navy2 },
  formChipText: { color: '#718091', fontSize: 9, fontWeight: '600' },
  formChipTextSelected: { color: C.navy, fontWeight: '800' },
  choiceBlock: { marginTop: 1, marginBottom: 5 },
  choiceTitle: { color: C.amber, fontSize: 9, fontWeight: '700', textAlign: 'right', marginBottom: 5 },
  choiceRow: { flexDirection: 'row', gap: 6 },
  choiceColumn: { gap: 5 },
  choiceChip: { borderWidth: 1, borderColor: '#E6DCC9', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6, backgroundColor: '#FBF9F5' },
  choiceChipSelected: { borderColor: C.gold, backgroundColor: '#F4EEDF' },
  choiceText: { color: '#80663E', fontSize: 9, textAlign: 'center', fontWeight: '600' },
  choiceTextSelected: { color: '#5E4829', fontWeight: '800' },
  warningBox: { padding: 9, borderRadius: 9, backgroundColor: '#FBF5EA', marginVertical: 5 },
  warningText: { color: '#82643B', fontSize: 9.5, lineHeight: 16, textAlign: 'right' },
  summaryHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 7, marginBottom: 3 },
  summaryTitle: { color: C.ink, fontSize: 11, fontWeight: '800' },
  readyBadge: { backgroundColor: '#E9F1EC', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 12 },
  readyBadgeText: { color: C.green, fontSize: 8, fontWeight: '700' },
  pendingBadge: { backgroundColor: '#F6F0E6', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 12 },
  pendingBadgeText: { color: C.amber, fontSize: 8, fontWeight: '700' },
  feeRows: { flexGrow: 0 },
  feeRow: { minHeight: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#F0F2F4', gap: 5 },
  feeName: { flex: 1, textAlign: 'right', color: '#667586', fontSize: 9.5 },
  feeValue: { color: '#34495E', fontSize: 9.5, fontWeight: '700', textAlign: 'left' },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22 },
  emptyIcon: { width: 52, height: 52, borderRadius: 17, backgroundColor: '#EEF2F5', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  emptyIconText: { color: C.navy2, fontSize: 28 },
  emptyTitle: { color: C.navy, fontSize: 14, fontWeight: '800', marginBottom: 5 },
  emptyCopy: { color: C.muted, fontSize: 10, lineHeight: 17, textAlign: 'center' },
  emptyCount: { color: C.gold, fontSize: 10, fontWeight: '700', marginTop: 10 },
  bottomArea: { marginTop: 'auto' },
  totalPanel: { minHeight: 66, backgroundColor: C.navy, borderRadius: 13, paddingHorizontal: 12, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  totalCopy: { flex: 1 },
  totalLabel: { color: C.white, fontSize: 12, fontWeight: '800', textAlign: 'right' },
  totalHint: { color: '#C0CAD4', fontSize: 8, marginTop: 3, textAlign: 'right' },
  totalValue: { color: C.white, fontSize: 21, fontWeight: '800' },
  totalCurrency: { color: '#DEC69D', fontSize: 10, fontWeight: '700' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  treasuryButton: { flex: 1, height: 38, borderRadius: 9, borderWidth: 1, borderColor: '#DDE4E9', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4 },
  treasuryButtonText: { color: C.navy2, fontSize: 9, fontWeight: '700' },
  buttonIcon: { color: C.gold, fontSize: 16, fontWeight: '700' },
  detailsButton: { width: 75, height: 38, borderRadius: 9, borderWidth: 1, borderColor: '#DDE4E9', alignItems: 'center', justifyContent: 'center' },
  detailsButtonText: { color: C.navy2, fontSize: 9, fontWeight: '700' },
  resetButton: { width: 39, height: 38, borderRadius: 9, borderWidth: 1, borderColor: '#DDE4E9', backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  resetIcon: { color: '#657587', fontSize: 21 },
  disabledButton: { opacity: 0.35 },
  footer: { height: 25, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5 },
  footerMark: { color: '#A0AAB4', fontSize: 6 },
  footerText: { color: '#909BA6', fontSize: 8 },
  footerVersion: { color: '#AAB2BA', fontSize: 8, marginLeft: 4 },
  modalBackdrop: { flex: 1, backgroundColor: '#0B1B2BCC', justifyContent: 'flex-end' },
  sheet: { width: '100%', maxHeight: '91%', backgroundColor: C.white, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 17, paddingTop: 16, paddingBottom: 12 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sheetHeadText: { flex: 1 },
  sheetTitle: { color: C.navy, fontSize: 17, fontWeight: '800', textAlign: 'right' },
  sheetSubtitle: { color: C.muted, fontSize: 10, marginTop: 3, textAlign: 'right' },
  closeButton: { width: 32, height: 32, borderRadius: 10, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center', marginLeft: 12 },
  closeButtonText: { color: '#5D6A77', fontSize: 23, lineHeight: 26 },
  searchInput: { height: 42, borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingHorizontal: 12, textAlign: 'right', color: C.ink, fontSize: 12, marginBottom: 8 },
  variantList: { flexGrow: 0, maxHeight: '78%' },
  variantOption: { minHeight: 53, borderBottomWidth: 1, borderBottomColor: '#EFF1F3', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 7, gap: 8 },
  variantOptionSelected: { backgroundColor: '#F6F8FA' },
  variantCopy: { flex: 1 },
  variantLabel: { color: C.ink, fontSize: 11, textAlign: 'right', fontWeight: '600' },
  variantMeta: { color: C.muted, fontSize: 8, textAlign: 'right', marginTop: 3 },
  selectedTick: { color: C.green, fontSize: 17, fontWeight: '800' },
  noResults: { color: C.muted, fontSize: 12, textAlign: 'center', padding: 30 },
  modalFootnote: { color: C.muted, fontSize: 9, textAlign: 'right', paddingTop: 8 },
  detailsScroll: { maxHeight: '82%' },
  detailsContent: { paddingBottom: 8 },
  detailOperation: { color: C.navy, fontSize: 11, fontWeight: '800', textAlign: 'right', marginBottom: 8 },
  detailLine: { borderBottomWidth: 1, borderBottomColor: C.line, paddingVertical: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  detailCopy: { flex: 1 },
  detailLabel: { color: C.ink, fontSize: 10, fontWeight: '800', textAlign: 'right' },
  detailText: { color: C.muted, fontSize: 9, textAlign: 'right', lineHeight: 16, marginTop: 3 },
  detailAmount: { color: C.navy, fontSize: 10, fontWeight: '800' },
  sourceNote: { color: C.amber, fontSize: 9, lineHeight: 16, textAlign: 'right', marginTop: 10 },
  sourceText: { color: '#657384', fontSize: 9, lineHeight: 17, textAlign: 'right', marginTop: 9 },
  detailFootnote: { color: '#8A96A2', fontSize: 8, lineHeight: 15, textAlign: 'right', marginTop: 12 },
  treasuryScroll: { maxHeight: '82%' },
  treasuryEditor: { gap: 7, paddingBottom: 8 },
  fiscalScenarioGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 6, marginBottom: 8 },
  fiscalScenarioChip: { width: '48%', minHeight: 38, borderWidth: 1, borderColor: C.line, borderRadius: 9, paddingHorizontal: 8, paddingVertical: 7, justifyContent: 'center', backgroundColor: C.white },
  fiscalScenarioChipSelected: { borderColor: C.gold, backgroundColor: '#F7F1E6' },
  fiscalScenarioText: { color: '#5E6D7D', fontSize: 9.5, textAlign: 'center', fontWeight: '600' },
  fiscalScenarioTextSelected: { color: C.navy, fontWeight: '800' },
  booleanOption: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32, paddingVertical: 3 },
  booleanBox: { width: 18, height: 18, borderRadius: 5, borderWidth: 1, borderColor: '#C7D0D8', alignItems: 'center', justifyContent: 'center' },
  booleanBoxSelected: { backgroundColor: C.navy, borderColor: C.navy },
  booleanTick: { color: C.white, fontSize: 12, fontWeight: '800' },
  booleanLabel: { color: C.navy2, fontSize: 10, fontWeight: '600' },
  fiscalPreview: { borderWidth: 1, borderColor: C.line, borderRadius: 11, padding: 10, marginBottom: 6, backgroundColor: C.soft },
  fiscalPreviewTitle: { color: C.navy, fontSize: 10, fontWeight: '800', marginBottom: 5, textAlign: 'right' },
  fiscalPreviewRow: { minHeight: 27, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: C.line },
  fiscalPreviewLabel: { color: C.muted, fontSize: 9.5 },
  fiscalPreviewValue: { color: C.ink, fontSize: 9.5, fontWeight: '800' },
  fiscalExplanation: { color: C.muted, fontSize: 9, lineHeight: 16, textAlign: 'right', marginTop: 7 },
  doneButton: { height: 43, borderRadius: 10, backgroundColor: C.navy, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  doneButtonText: { color: C.white, fontSize: 11, fontWeight: '800' },
});
