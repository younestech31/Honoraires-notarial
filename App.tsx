import React, { useMemo, useState } from 'react';
import {
  Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, SafeAreaView,
  StatusBar, StyleSheet, Text, TextInput, View, useWindowDimensions
} from 'react-native';

const COLORS = {
  navy: '#172C43', navySoft: '#243E59', gold: '#C29A5B',
  background: '#F2F4F6', white: '#FFFFFF', ink: '#1B2E42',
  muted: '#7D8996', line: '#E9EDF1', pale: '#F7F8FA',
  green: '#527C65', amber: '#987541'
};

const OPERATIONS = [
  'بيع عقار',
  'هبة عقارية',
  'إيجار',
  'وكالة',
  'رهن رسمي',
  'قسمة',
  'عقد شركة',
  'عملية أخرى'
];

const FEES = [
  'أتعاب الموثق',
  'الرسم على القيمة المضافة (TVA)',
  'حقوق التسجيل',
  'الإشهار العقاري',
  'رسوم الطابع',
  'رسوم أخرى'
];

function formatAmount(raw: string) {
  const digits = raw.replace(/\\D/g, '');
  return digits.replace(/\\B(?=(\\d{3})+(?!\\d))/g, ' ');
}

function NativeModal({
  visible, onClose, title, children
}: { visible: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.scrim} onPress={onClose}>
        <Pressable style={styles.modalCard} onPress={() => undefined}>
          <View style={styles.modalHeader}>
            <View>
              <Text style={styles.modalTitle}>{title}</Text>
              <Text style={styles.modalSubtitle}>حاسبة الرسوم والأتعاب التوثيقية</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="إغلاق" onPress={onClose} style={styles.closeButton}>
              <Text style={styles.closeText}>×</Text>
            </Pressable>
          </View>
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export default function App() {
  const [operation, setOperation] = useState(OPERATIONS[0]);
  const [amount, setAmount] = useState('');
  const [operationPicker, setOperationPicker] = useState(false);
  const [detailsVisible, setDetailsVisible] = useState(false);
  const { height } = useWindowDimensions();
  const compact = height < 700;
  const formattedAmount = useMemo(() => formatAmount(amount), [amount]);

  const reset = () => {
    Keyboard.dismiss();
    setOperation(OPERATIONS[0]);
    setAmount('');
    setDetailsVisible(false);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
      <KeyboardAvoidingView
        style={styles.keyboardRoot}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.screen, compact && styles.screenCompact]}>
          <View style={styles.header}>
            <View style={styles.brand}>
              <View style={styles.brandMark}><Text style={styles.brandLetter}>ح</Text></View>
              <View>
                <Text style={styles.appTitle}>حاسبة الموثق</Text>
                <Text style={styles.appSubtitle}>الرسوم والأتعاب التوثيقية</Text>
              </View>
            </View>
            <View style={styles.offlinePill}>
              <View style={styles.offlineDot} />
              <Text style={styles.offlineText}>تعمل دون إنترنت</Text>
            </View>
          </View>

          <View style={[styles.calculatorCard, compact && styles.calculatorCardCompact]}>
            <Text style={styles.fieldLabel}>نوع العملية</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="اختيار نوع العملية"
              onPress={() => { Keyboard.dismiss(); setOperationPicker(true); }}
              style={styles.selectField}
            >
              <Text style={styles.selectValue}>{operation}</Text>
              <Text style={styles.chevron}>⌄</Text>
            </Pressable>

            <View style={styles.amountLabelRow}>
              <Text style={styles.fieldLabel}>قيمة العملية</Text>
              <Text style={styles.fieldHint}>بالدينار الجزائري</Text>
            </View>
            <View style={styles.amountField}>
              <TextInput
                accessibilityLabel="قيمة العملية بالدينار الجزائري"
                value={formattedAmount}
                onChangeText={value => setAmount(value.replace(/\\D/g, ''))}
                placeholder="أدخل المبلغ"
                placeholderTextColor="#AAB3BD"
                keyboardType="number-pad"
                returnKeyType="done"
                onSubmitEditing={Keyboard.dismiss}
                style={styles.amountInput}
                textAlign="right"
                selectionColor={COLORS.gold}
              />
              <Text style={styles.currency}>دج</Text>
            </View>

            <View style={styles.summaryHeader}>
              <Text style={styles.summaryTitle}>تفصيل الرسوم</Text>
              <View style={styles.pendingBadge}>
                <Text style={styles.pendingText}>قيد تدقيق القواعد</Text>
              </View>
            </View>

            <View style={styles.feeList}>
              {FEES.map((fee, index) => (
                <View key={fee} style={[styles.feeRow, index === FEES.length - 1 && styles.lastFeeRow]}>
                  <Text style={styles.feeName}>{fee}</Text>
                  <Text style={styles.feeValue}>—</Text>
                </View>
              ))}
            </View>

            <View style={styles.totalPanel}>
              <View style={styles.totalCopy}>
                <Text style={styles.totalLabel}>المبلغ الإجمالي</Text>
                <Text style={styles.totalHint}>
                  {amount.length > 0 ? 'سيظهر بعد اعتماد قواعد الحساب' : 'أدخل قيمة العملية للبدء'}
                </Text>
              </View>
              <Text style={styles.totalValue}>— <Text style={styles.totalCurrency}>دج</Text></Text>
            </View>

            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                onPress={() => { Keyboard.dismiss(); setDetailsVisible(true); }}
                style={({ pressed }) => [styles.detailsButton, pressed && styles.pressed]}
              >
                <Text style={styles.detailsIcon}>ⓘ</Text>
                <Text style={styles.detailsButtonText}>تفاصيل النسب والحساب</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="حساب جديد"
                onPress={reset}
                style={({ pressed }) => [styles.resetButton, pressed && styles.pressed]}
              >
                <Text style={styles.resetIcon}>↻</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerMark}>◆</Text>
            <Text style={styles.footerText}>أداة مساعدة — تُراجع القواعد قبل اعتماد النتائج</Text>
          </View>
        </View>
      </KeyboardAvoidingView>

      <NativeModal visible={operationPicker} onClose={() => setOperationPicker(false)} title="اختر نوع العملية">
        <View style={styles.optionsList}>
          {OPERATIONS.map(item => (
            <Pressable
              key={item}
              onPress={() => { setOperation(item); setOperationPicker(false); }}
              style={[styles.option, item === operation && styles.optionSelected]}
            >
              <Text style={[styles.optionText, item === operation && styles.optionTextSelected]}>{item}</Text>
              {item === operation ? <Text style={styles.optionCheck}>✓</Text> : null}
            </Pressable>
          ))}
        </View>
      </NativeModal>

      <NativeModal visible={detailsVisible} onClose={() => setDetailsVisible(false)} title="تفاصيل الحساب">
        <View style={styles.notice}>
          <Text style={styles.noticeIcon}>ⓘ</Text>
          <Text style={styles.noticeText}>
            ستعرض هذه المساحة النسب والشرائح وأساس الحساب للتعلّم. لا تُعرض حالياً أي نسبة أو نتيجة غير متحقق منها.
          </Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>العملية المختارة</Text>
          <Text style={styles.detailValue}>{operation}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>قيمة العملية</Text>
          <Text style={styles.detailValue}>{formattedAmount || '—'} دج</Text>
        </View>
        <View style={[styles.detailRow, styles.lastDetailRow]}>
          <Text style={styles.detailLabel}>حالة قواعد الحساب</Text>
          <Text style={styles.detailStatus}>قيد التحقق</Text>
        </View>
      </NativeModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  keyboardRoot: { flex: 1 },
  screen: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 8, paddingBottom: 5 },
  screenCompact: { paddingHorizontal: 14, paddingTop: 4 },
  header: { minHeight: 76, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: { width: 43, height: 43, borderRadius: 13, backgroundColor: COLORS.navy, alignItems: 'center', justifyContent: 'center' },
  brandLetter: { color: COLORS.gold, fontSize: 24, fontWeight: '700' },
  appTitle: { color: COLORS.navy, fontSize: 18, fontWeight: '800', textAlign: 'right' },
  appSubtitle: { color: COLORS.muted, fontSize: 10, marginTop: 2, textAlign: 'right' },
  offlinePill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, paddingVertical: 6, backgroundColor: '#E8F0EB', borderRadius: 20 },
  offlineDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.green },
  offlineText: { color: COLORS.green, fontSize: 9, fontWeight: '600' },
  calculatorCard: { flex: 1, minHeight: 0, backgroundColor: COLORS.white, borderWidth: 1, borderColor: '#E7EBEF', borderRadius: 21, padding: 16, justifyContent: 'flex-start' },
  calculatorCardCompact: { padding: 13 },
  fieldLabel: { color: '#35485C', fontSize: 12, fontWeight: '700', textAlign: 'right' },
  selectField: { height: 46, borderWidth: 1, borderColor: '#DEE4E9', borderRadius: 11, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 7 },
  selectValue: { color: COLORS.ink, fontSize: 13, fontWeight: '600' },
  chevron: { color: '#82909D', fontSize: 21, marginTop: -7 },
  amountLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 15 },
  fieldHint: { color: '#8995A1', fontSize: 10 },
  amountField: { height: 49, borderWidth: 1, borderColor: '#DEE4E9', borderRadius: 11, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', marginTop: 7 },
  amountInput: { flex: 1, padding: 0, color: COLORS.navy, fontSize: 22, fontWeight: '700', writingDirection: 'ltr' },
  currency: { color: '#778695', fontSize: 12, marginLeft: 8 },
  summaryHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 17, marginBottom: 4 },
  summaryTitle: { color: COLORS.ink, fontSize: 12, fontWeight: '800' },
  pendingBadge: { backgroundColor: '#F6F0E6', borderRadius: 20, paddingHorizontal: 8, paddingVertical: 4 },
  pendingText: { color: COLORS.amber, fontSize: 9, fontWeight: '600' },
  feeList: { flexGrow: 0 },
  feeRow: { minHeight: 34, borderBottomWidth: 1, borderBottomColor: '#F0F2F4', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  lastFeeRow: { borderBottomWidth: 0 },
  feeName: { color: '#627183', fontSize: 10.5, textAlign: 'right', flex: 1 },
  feeValue: { color: '#34495E', fontSize: 12, fontWeight: '700', minWidth: 32, textAlign: 'left' },
  totalPanel: { marginTop: 'auto', minHeight: 70, borderRadius: 13, backgroundColor: COLORS.navy, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  totalCopy: { flex: 1 },
  totalLabel: { color: COLORS.white, fontSize: 13, fontWeight: '800', textAlign: 'right' },
  totalHint: { color: '#BAC6D1', fontSize: 9, marginTop: 4, textAlign: 'right' },
  totalValue: { color: COLORS.white, fontSize: 24, fontWeight: '800' },
  totalCurrency: { color: '#D9C59F', fontSize: 11, fontWeight: '600' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  detailsButton: { flex: 1, height: 42, borderRadius: 10, borderWidth: 1, borderColor: '#DEE4E9', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: COLORS.white },
  detailsIcon: { color: COLORS.navySoft, fontSize: 17, fontWeight: '700' },
  detailsButtonText: { color: COLORS.navySoft, fontSize: 11, fontWeight: '700' },
  resetButton: { width: 45, height: 42, borderRadius: 10, borderWidth: 1, borderColor: '#DEE4E9', alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.pale },
  resetIcon: { color: '#657587', fontSize: 22 },
  pressed: { opacity: 0.68 },
  footer: { height: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  footerMark: { color: '#93A0AC', fontSize: 7 },
  footerText: { color: '#8995A1', fontSize: 9 },
  scrim: { flex: 1, backgroundColor: '#0B1B2B80', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalCard: { width: '100%', maxWidth: 430, backgroundColor: COLORS.white, borderRadius: 21, padding: 19 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  modalTitle: { color: COLORS.navy, fontSize: 17, fontWeight: '800', textAlign: 'right' },
  modalSubtitle: { color: COLORS.muted, fontSize: 10, marginTop: 3, textAlign: 'right' },
  closeButton: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#F0F2F4', alignItems: 'center', justifyContent: 'center' },
  closeText: { color: '#5B6A79', fontSize: 24, lineHeight: 27 },
  optionsList: { gap: 5 },
  option: { minHeight: 42, borderRadius: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  optionSelected: { backgroundColor: '#F1F4F7' },
  optionText: { color: '#526274', fontSize: 12, fontWeight: '500' },
  optionTextSelected: { color: COLORS.navy, fontWeight: '800' },
  optionCheck: { color: COLORS.gold, fontSize: 16, fontWeight: '800' },
  notice: { backgroundColor: '#F4F6F8', borderRadius: 12, padding: 12, flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginBottom: 14 },
  noticeIcon: { color: COLORS.navySoft, fontSize: 18 },
  noticeText: { flex: 1, color: '#667689', fontSize: 11, lineHeight: 19, textAlign: 'right' },
  detailRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#EDF0F2' },
  lastDetailRow: { borderBottomWidth: 0 },
  detailLabel: { color: '#7B8997', fontSize: 11 },
  detailValue: { color: COLORS.ink, fontSize: 11, fontWeight: '700' },
  detailStatus: { color: COLORS.amber, fontSize: 11, fontWeight: '700' }
});
