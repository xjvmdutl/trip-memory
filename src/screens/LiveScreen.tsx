import React, { useMemo, useState } from 'react';
import {
  Alert,
  Image,
  ImageBackground,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { colors, radii, spacing } from '../theme/tokens';
import { useApp } from '../store/AppContext';
import { ExpenseCategory, PackingCategory, PaymentMethod } from '../types';
import { generatePackingListWithAI, parseReceiptWithAI } from '../services/ai/client';
import { formatRateTimestamp } from '../services/exchange/exchangeRateService';
import {
  computeBudgetSummary,
  convertToKRW,
  formatCurrency,
  formatKRW,
  getCurrencyPreset,
} from '../utils/currency';
import { formatDateKey } from '../utils/date';
import { computeTripBudgetIntelligence } from '../utils/tripAnalytics';
import { EXPENSE_CATEGORY_LABELS, PACKING_CATEGORY_LABELS } from '../utils/tripDefaults';
import { getCategoryPhoto, getDestinationPhoto } from '../utils/travelPhotos';
import { AppTab, TripSwitcherBar } from '../components/TripSwitcherBar';
import { Button, ProgressBar } from '../components/ui/Primitives';
import { Icon } from '../components/ui/Icons';

const EXPENSE_CATS: ExpenseCategory[] = [
  'food',
  'transit',
  'shopping',
  'activity',
  'stay',
  'flight',
  'etc',
];

const PACKING_CATS: PackingCategory[] = [
  'docs',
  'electronics',
  'clothes',
  'toiletries',
  'medicine',
  'etc',
];

const PACKING_EMOJI: Record<PackingCategory, string> = {
  docs: '🛂',
  electronics: '🔌',
  clothes: '👕',
  toiletries: '🧴',
  medicine: '💊',
  etc: '🎒',
};

const PAY_METHODS: Array<{ id: PaymentMethod; label: string }> = [
  { id: 'card', label: '카드' },
  { id: 'cash', label: '현금' },
  { id: 'ic', label: '교통카드' },
];

export const LiveScreen: React.FC<{ onNavigate: (tab: AppTab) => void }> = ({ onNavigate }) => {
  const {
    state,
    aiConfig,
    activePersona,
    activeTrip,
    isRefreshingRates,
    refreshExchangeRates,
    addExpense,
    deleteExpense,
    addPackingItem,
    addPackingItemsBatch,
    togglePackingItem,
    deletePackingItem,
  } = useApp();

  const [subTab, setSubTab] = useState<'expenses' | 'packing'>('expenses');
  const [sheet, setSheet] = useState<null | 'addExpense' | 'addPacking'>(null);

  // Expense sheet state
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('food');
  const [expCurrency, setExpCurrency] = useState(activeTrip.currency);
  const [expPaidBy, setExpPaidBy] = useState(activeTrip.companions[0] ?? '나');
  const [expSplitAmong, setExpSplitAmong] = useState<string[]>(
    activeTrip.companions.length > 0 ? activeTrip.companions : ['나']
  );
  const [expPayMethod, setExpPayMethod] = useState<PaymentMethod>('card');
  const [receiptUri, setReceiptUri] = useState<string | undefined>(undefined);
  const [scanningReceipt, setScanningReceipt] = useState(false);

  // Packing state
  const [packFilter, setPackFilter] = useState<'all' | 'unpacked' | 'essential'>('all');
  const [packName, setPackName] = useState('');
  const [packCategory, setPackCategory] = useState<PackingCategory>('etc');
  const [packEssential, setPackEssential] = useState(false);
  const [generatingPack, setGeneratingPack] = useState(false);

  const budget = useMemo(
    () => computeBudgetSummary(activeTrip.expenses, activeTrip.totalBudgetKRW),
    [activeTrip.expenses, activeTrip.totalBudgetKRW]
  );
  const pace = useMemo(() => computeTripBudgetIntelligence(activeTrip), [activeTrip]);
  const heroPhoto = useMemo(
    () => getDestinationPhoto(activeTrip.destination, activeTrip.country),
    [activeTrip.destination, activeTrip.country]
  );

  const packedCount = useMemo(
    () => activeTrip.packingList.filter((p) => p.packed).length,
    [activeTrip.packingList]
  );
  const uncheckedEssentials = useMemo(
    () => activeTrip.packingList.filter((p) => p.essential && !p.packed).length,
    [activeTrip.packingList]
  );

  const effectiveRate =
    expCurrency === 'KRW'
      ? 1
      : expCurrency === activeTrip.currency
        ? activeTrip.exchangeRateToKRW
        : state.exchangeRateCache?.ratesToKRW?.[expCurrency] ??
          getCurrencyPreset(expCurrency).defaultRateToKRW;

  const previewKRW = useMemo(() => {
    const num = Number(expAmount.replace(/,/g, ''));
    return num > 0 ? convertToKRW(num, effectiveRate) : 0;
  }, [expAmount, effectiveRate]);

  const toggleSplitMember = (name: string) => {
    setExpSplitAmong((prev) => {
      const has = prev.includes(name);
      if (has && prev.length === 1) return prev;
      return has ? prev.filter((m) => m !== name) : [...prev, name];
    });
  };

  const handleScanReceipt = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('권한 필요', '영수증 인식을 위해 앨범 권한을 허용해주세요.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({ quality: 0.7 });
      if (result.canceled || !result.assets?.[0]?.uri) return;
      const uri = result.assets[0].uri;
      setReceiptUri(uri);
      setScanningReceipt(true);
      setSheet('addExpense');

      const parsed = await parseReceiptWithAI({
        config: aiConfig,
        trip: activeTrip,
        description: expTitle,
        imageUri: uri,
      });

      setExpTitle(parsed.title);
      setExpCategory(parsed.category);
      if (parsed.amountOriginal > 0) setExpAmount(String(parsed.amountOriginal));
      if (parsed.currency) setExpCurrency(parsed.currency);
    } catch (err) {
      Alert.alert('인식 실패', err instanceof Error ? err.message : '영수증을 읽지 못했어요.');
    } finally {
      setScanningReceipt(false);
    }
  };

  const handleAddExpense = () => {
    const rawNum = Number(expAmount.replace(/,/g, ''));
    if (!expTitle.trim() || !Number.isFinite(rawNum) || rawNum <= 0) {
      Alert.alert('입력 필요', '항목과 금액을 입력해주세요.');
      return;
    }
    const amountKRW = convertToKRW(rawNum, effectiveRate);
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    addExpense({
      date: formatDateKey(now),
      time: timeStr,
      title: expTitle.trim(),
      category: expCategory,
      amountOriginal: rawNum,
      currency: expCurrency,
      amountKRW,
      paidBy: expPaidBy || activeTrip.companions[0] || '나',
      splitAmong:
        expSplitAmong.length > 0
          ? expSplitAmong
          : activeTrip.companions.length > 0
            ? activeTrip.companions
            : ['나'],
      paymentMethod: expPayMethod,
      receiptImageUri: receiptUri,
    });

    setExpTitle('');
    setExpAmount('');
    setReceiptUri(undefined);
    setSheet(null);
  };

  const handleGeneratePacking = async () => {
    setGeneratingPack(true);
    try {
      const res = await generatePackingListWithAI({
        config: aiConfig,
        state,
        trip: activeTrip,
        persona: activePersona,
      });
      addPackingItemsBatch(res.items);
    } finally {
      setGeneratingPack(false);
    }
  };

  const handleAddPacking = () => {
    if (!packName.trim()) return;
    addPackingItem({
      category: packCategory,
      name: packName.trim(),
      quantity: 1,
      essential: packEssential,
      packed: false,
    });
    setPackName('');
    setPackEssential(false);
    setSheet(null);
  };

  const filteredPacking = useMemo(
    () =>
      activeTrip.packingList.filter((p) => {
        if (packFilter === 'unpacked') return !p.packed;
        if (packFilter === 'essential') return Boolean(p.essential);
        return true;
      }),
    [activeTrip.packingList, packFilter]
  );

  return (
    <View style={styles.root}>
      <TripSwitcherBar currentStage="live" onNavigateTab={onNavigate} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Visual Wallet Hero */}
        <View style={styles.topSection}>
          <ImageBackground
            source={{ uri: heroPhoto }}
            style={styles.walletCard}
            imageStyle={{ borderRadius: 22 }}
          >
            <View style={styles.walletScrim}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.walletLabel}>남은 여행 예산</Text>
                {activeTrip.currency !== 'KRW' ? (
                  <Pressable
                    onPress={() => refreshExchangeRates(true)}
                    disabled={isRefreshingRates}
                    style={styles.ratePill}
                    hitSlop={6}
                  >
                    <Text style={styles.ratePillText}>
                      {isRefreshingRates
                        ? '환율 갱신...'
                        : `1 ${activeTrip.currency} = ${activeTrip.exchangeRateToKRW}원 ↻`}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <Text style={styles.walletBig}>
                {budget.remainingKRW < 0 ? '-' : ''}
                {formatKRW(Math.abs(budget.remainingKRW))}
              </Text>

              <View style={{ gap: 6 }}>
                <ProgressBar
                  value={budget.totalSpentKRW}
                  max={Math.max(1, activeTrip.totalBudgetKRW)}
                  color={budget.overBudget ? colors.danger : colors.white}
                  height={4}
                />
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={styles.walletSub}>
                    총 지출 {formatKRW(budget.totalSpentKRW)}
                  </Text>
                  <Text style={styles.walletSub}>
                    하루 권장 {formatKRW(pace.dailyAllowanceKRW)}
                  </Text>
                </View>
              </View>
            </View>
          </ImageBackground>

          {/* 2 Big Friendly Action Buttons */}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable
              onPress={() => {
                setExpCurrency(activeTrip.currency);
                setSheet('addExpense');
              }}
              style={[styles.bigBtn, { backgroundColor: colors.primary }]}
            >
              <Icon name="plus" size={18} color={colors.white} />
              <Text style={styles.bigBtnText}>지출 쓰기</Text>
            </Pressable>
            <Pressable
              onPress={handleScanReceipt}
              style={[styles.bigBtn, { backgroundColor: colors.surfaceSheet }]}
            >
              <Icon name="camera" size={18} color={colors.white} />
              <Text style={styles.bigBtnText}>
                {scanningReceipt ? '읽는 중...' : '영수증 스캔'}
              </Text>
            </Pressable>
          </View>

          {/* Clean 2-Tab Switch */}
          <View style={styles.segBar}>
            <Pressable
              onPress={() => setSubTab('expenses')}
              style={[styles.segBtn, subTab === 'expenses' && styles.segBtnActive]}
            >
              <Text style={[styles.segText, subTab === 'expenses' && styles.segTextActive]}>
                지출 내역 ({activeTrip.expenses.length})
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setSubTab('packing')}
              style={[styles.segBtn, subTab === 'packing' && styles.segBtnActive]}
            >
              <Text style={[styles.segText, subTab === 'packing' && styles.segTextActive]}>
                준비물 ({packedCount}/{activeTrip.packingList.length})
              </Text>
            </Pressable>
          </View>
        </View>

        {subTab === 'expenses' ? (
          <View style={styles.feedList}>
            {activeTrip.expenses.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>아직 지출 기록이 없어요</Text>
                <Text style={styles.emptySub}>위 ‘지출 쓰기’나 ‘영수증 스캔’으로 바로 적어보세요</Text>
              </View>
            ) : (
              activeTrip.expenses.map((e) => (
                <View key={e.id} style={styles.feedCard}>
                  <Image
                    source={{ uri: e.receiptImageUri || getCategoryPhoto(e.category) }}
                    style={styles.feedThumb}
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.feedTitle} numberOfLines={1}>
                      {e.title}
                    </Text>
                    <Text style={styles.feedSub}>
                      {EXPENSE_CATEGORY_LABELS[e.category]} · {e.paidBy} 결제
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', marginRight: 6 }}>
                    <Text style={styles.feedAmt}>{formatKRW(e.amountKRW)}</Text>
                    {e.currency !== 'KRW' ? (
                      <Text style={styles.feedOrig}>
                        {formatCurrency(e.amountOriginal, e.currency)}
                      </Text>
                    ) : null}
                  </View>
                  <Pressable onPress={() => deleteExpense(e.id)} hitSlop={8}>
                    <Icon name="trash" size={15} color={colors.textMuted} />
                  </Pressable>
                </View>
              ))
            )}
          </View>
        ) : (
          <View style={styles.feedList}>
            {/* Packing filter & quick buttons */}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {(
                  [
                    ['all', '전체'],
                    ['unpacked', '미체크'],
                    ['essential', `필수${uncheckedEssentials > 0 ? ` ${uncheckedEssentials}` : ''}`],
                  ] as const
                ).map(([id, label]) => (
                  <Pressable
                    key={id}
                    onPress={() => setPackFilter(id)}
                    style={[styles.chip, packFilter === id && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, packFilter === id && styles.chipTextActive]}>
                      {label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <Pressable onPress={handleGeneratePacking} disabled={generatingPack} hitSlop={6}>
                  <Text style={styles.linkText}>{generatingPack ? '...' : 'AI 추천'}</Text>
                </Pressable>
                <Pressable onPress={() => setSheet('addPacking')} hitSlop={6}>
                  <Text style={styles.linkText}>+ 추가</Text>
                </Pressable>
              </View>
            </View>

            {filteredPacking.map((item) => (
              <Pressable
                key={item.id}
                onPress={() => togglePackingItem(item.id)}
                style={[styles.packCard, item.packed && { opacity: 0.55 }]}
              >
                <Text style={{ fontSize: 22 }}>{PACKING_EMOJI[item.category]}</Text>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.feedTitle,
                      item.packed && { textDecorationLine: 'line-through' },
                    ]}
                  >
                    {item.name}
                  </Text>
                  <Text style={styles.feedSub}>
                    {PACKING_CATEGORY_LABELS[item.category]}
                    {item.essential ? ' · 필수' : ''}
                  </Text>
                </View>
                <View style={[styles.checkCircle, item.packed && styles.checkCircleOn]}>
                  {item.packed ? <Icon name="check" size={14} color={colors.white} /> : null}
                </View>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    deletePackingItem(item.id);
                  }}
                  hitSlop={8}
                >
                  <Icon name="trash" size={14} color={colors.textMuted} />
                </Pressable>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Bottom Sheet: Add Expense */}
      <Modal
        visible={sheet === 'addExpense'}
        transparent
        animationType="slide"
        onRequestClose={() => setSheet(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>지출 기록</Text>
              <Pressable onPress={() => setSheet(null)} hitSlop={8}>
                <Icon name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <View style={{ gap: 12 }}>
              {receiptUri ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Image source={{ uri: receiptUri }} style={{ width: 44, height: 44, borderRadius: 10 }} />
                  <Text style={{ color: colors.primary, fontSize: 12, flex: 1 }}>
                    {scanningReceipt ? 'AI가 영수증을 읽고 있어요...' : '영수증 인식 완료! 확인 후 저장하세요.'}
                  </Text>
                </View>
              ) : null}

              <TextInput
                value={expTitle}
                onChangeText={setExpTitle}
                placeholder="어디에 썼나요? (예: 라멘, 편의점, 지하철)"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
              />

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  value={expAmount}
                  onChangeText={setExpAmount}
                  placeholder={`금액 (${expCurrency})`}
                  placeholderTextColor={colors.textMuted}
                  keyboardType="decimal-pad"
                  style={[styles.input, { flex: 1, fontSize: 18, fontWeight: '700' }]}
                />
                <Pressable
                  onPress={() =>
                    setExpCurrency((prev) =>
                      prev === activeTrip.currency ? 'KRW' : activeTrip.currency
                    )
                  }
                  style={styles.curBtn}
                >
                  <Text style={styles.curBtnText}>{expCurrency}</Text>
                </Pressable>
              </View>

              {previewKRW > 0 && expCurrency !== 'KRW' ? (
                <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '700' }}>
                  ≈ 원화 {formatKRW(previewKRW)} ({formatRateTimestamp(activeTrip.exchangeRateUpdatedAt)})
                </Text>
              ) : null}

              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {EXPENSE_CATS.map((c) => (
                    <Pressable
                      key={c}
                      onPress={() => setExpCategory(c)}
                      style={[styles.chip, expCategory === c && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, expCategory === c && styles.chipTextActive]}>
                        {EXPENSE_CATEGORY_LABELS[c]}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </ScrollView>

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  {(activeTrip.companions.length > 0 ? activeTrip.companions : ['나']).map((p) => (
                    <Pressable
                      key={p}
                      onPress={() => setExpPaidBy(p)}
                      style={[styles.chip, expPaidBy === p && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, expPaidBy === p && styles.chipTextActive]}>
                        결제: {p}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {PAY_METHODS.map((pm) => (
                    <Pressable
                      key={pm.id}
                      onPress={() => setExpPayMethod(pm.id)}
                      style={[styles.chip, expPayMethod === pm.id && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, expPayMethod === pm.id && styles.chipTextActive]}>
                        {pm.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              {activeTrip.companions.length > 1 ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <Text style={styles.feedSub}>함께 나누기:</Text>
                  {activeTrip.companions.map((p) => (
                    <Pressable
                      key={`sp_${p}`}
                      onPress={() => toggleSplitMember(p)}
                      style={[styles.chip, expSplitAmong.includes(p) && styles.chipActive]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          expSplitAmong.includes(p) && styles.chipTextActive,
                        ]}
                      >
                        {p}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}

              <Button title="저장하기" onPress={handleAddExpense} />
            </View>
          </View>
        </View>
      </Modal>

      {/* Bottom Sheet: Add Packing Item */}
      <Modal
        visible={sheet === 'addPacking'}
        transparent
        animationType="slide"
        onRequestClose={() => setSheet(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>준비물 추가</Text>
              <Pressable onPress={() => setSheet(null)} hitSlop={8}>
                <Icon name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            <View style={{ gap: 10 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {PACKING_CATS.map((c) => (
                    <Pressable
                      key={c}
                      onPress={() => setPackCategory(c)}
                      style={[styles.chip, packCategory === c && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, packCategory === c && styles.chipTextActive]}>
                        {PACKING_EMOJI[c]} {PACKING_CATEGORY_LABELS[c]}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </ScrollView>
              <TextInput
                value={packName}
                onChangeText={setPackName}
                placeholder="준비물 이름 (예: 선글라스, 보조배터리)"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
              />
              <Pressable
                onPress={() => setPackEssential((v) => !v)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}
              >
                <View style={[styles.checkCircleSm, packEssential && styles.checkCircleOn]}>
                  {packEssential ? <Icon name="check" size={11} color={colors.white} /> : null}
                </View>
                <Text style={styles.chipText}>필수 준비물로 표시</Text>
              </Pressable>
              <Button title="추가하기" onPress={handleAddPacking} />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { flex: 1 },
  content: { paddingBottom: 32, gap: 14 },
  topSection: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: 12 },
  walletCard: {
    height: 176,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
  },
  walletScrim: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.52)',
    padding: 18,
    justifyContent: 'space-between',
  },
  walletLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '600' },
  ratePill: {
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.full,
  },
  ratePillText: { color: '#7DD3FC', fontSize: 11, fontWeight: '700' },
  walletBig: { color: colors.white, fontSize: 30, fontWeight: '800', letterSpacing: -0.8 },
  walletSub: { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '600' },
  bigBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 13,
    borderRadius: 16,
  },
  bigBtnText: { color: colors.white, fontSize: 14, fontWeight: '700' },
  segBar: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceSheet,
    borderRadius: 14,
    padding: 4,
  },
  segBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: 11,
  },
  segBtnActive: { backgroundColor: colors.surfaceMuted },
  segText: { color: colors.textMuted, fontSize: 13, fontWeight: '700' },
  segTextActive: { color: colors.white },
  feedList: { paddingHorizontal: spacing.lg, gap: 10 },
  emptyCard: {
    backgroundColor: colors.surfaceSheet,
    borderRadius: 18,
    padding: 28,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: { color: colors.white, fontSize: 15, fontWeight: '700' },
  emptySub: { color: colors.textMuted, fontSize: 12 },
  feedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surfaceSheet,
    padding: 10,
    borderRadius: 16,
  },
  feedThumb: { width: 52, height: 52, borderRadius: 12, backgroundColor: colors.surfaceElevated },
  feedTitle: { color: colors.white, fontSize: 14, fontWeight: '700' },
  feedSub: { color: colors.textMuted, fontSize: 12 },
  feedAmt: { color: colors.white, fontSize: 15, fontWeight: '800' },
  feedOrig: { color: colors.textMuted, fontSize: 11 },
  packCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surfaceSheet,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 16,
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.8,
    borderColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircleSm: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircleOn: { backgroundColor: colors.success, borderColor: colors.success },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceElevated,
  },
  chipActive: { backgroundColor: colors.white },
  chipText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: colors.black, fontWeight: '700' },
  linkText: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.surfaceSheet,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: spacing.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalTitle: { color: colors.white, fontSize: 17, fontWeight: '800' },
  input: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: colors.text,
    fontSize: 14,
  },
  curBtn: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 12,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  curBtnText: { color: colors.white, fontSize: 14, fontWeight: '800' },
});
