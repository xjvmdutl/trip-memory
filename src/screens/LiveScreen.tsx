import React, { useMemo, useState } from 'react';
import {
  Alert,
  Image,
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
import { AppTab, TripSwitcherBar } from '../components/TripSwitcherBar';
import { Button, Card, ProgressBar, SectionHeader } from '../components/ui/Primitives';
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
    setTripStage,
  } = useApp();

  const [subTab, setSubTab] = useState<'expenses' | 'packing'>('expenses');
  const [rateNotice, setRateNotice] = useState<string | null>(null);

  // Expense input
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('food');
  const [expCurrency, setExpCurrency] = useState(activeTrip.currency);
  const [expPaidBy, setExpPaidBy] = useState(activeTrip.companions[0] ?? '나');
  const [expSplitAmong, setExpSplitAmong] = useState<string[]>(
    activeTrip.companions.length > 0 ? activeTrip.companions : ['나']
  );
  const [expPayMethod, setExpPayMethod] = useState<PaymentMethod>('card');
  const [showExpOptions, setShowExpOptions] = useState(false);
  const [receiptUri, setReceiptUri] = useState<string | undefined>(undefined);
  const [scanningReceipt, setScanningReceipt] = useState(false);
  const [receiptMsg, setReceiptMsg] = useState<string | null>(null);

  // Packing input & filter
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

  const toggleSplitMember = (name: string) => {
    setExpSplitAmong((prev) => {
      const has = prev.includes(name);
      if (has && prev.length === 1) return prev;
      return has ? prev.filter((m) => m !== name) : [...prev, name];
    });
  };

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

  const handleRefreshRate = async () => {
    const res = await refreshExchangeRates(true);
    setRateNotice(res.message);
  };

  const handlePickReceipt = async (useCamera: boolean) => {
    try {
      const perm = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('권한 필요', '영수증 인식을 위해 카메라/앨범 권한을 허용해주세요.');
        return;
      }

      const result = useCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.7 })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.7 });

      if (result.canceled || !result.assets?.[0]?.uri) return;
      const uri = result.assets[0].uri;
      setReceiptUri(uri);
      setScanningReceipt(true);
      setReceiptMsg(null);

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
      setReceiptMsg(
        parsed.isDemo ? '체험 모드 자동 입력 완료 · 확인 후 저장하세요.' : '영수증 인식 완료 · 확인 후 저장하세요.'
      );
    } catch (err) {
      setReceiptMsg(err instanceof Error ? err.message : '영수증 분석에 실패했습니다.');
    } finally {
      setScanningReceipt(false);
    }
  };

  const handleAddExpense = () => {
    const rawNum = Number(expAmount.replace(/,/g, ''));
    if (!expTitle.trim() || !Number.isFinite(rawNum) || rawNum <= 0) {
      Alert.alert('입력 필요', '지출 항목과 금액을 입력해주세요.');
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
    setReceiptMsg(null);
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
    } catch (err) {
      Alert.alert('추천 실패', err instanceof Error ? err.message : '준비물 생성에 실패했습니다.');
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
  };

  return (
    <View style={styles.root}>
      <TripSwitcherBar currentStage="live" onNavigateTab={onNavigate} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Clean Hero Budget + 1-Line Live Exchange Rate */}
        <Card style={{ paddingBottom: 0 }}>
          <View style={styles.heroRow}>
            <View>
              <Text style={styles.heroLabel}>지금까지 쓴 금액</Text>
              <Text style={styles.heroAmount}>{formatKRW(budget.totalSpentKRW)}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.heroLabel}>남은 예산</Text>
              <Text
                style={[
                  styles.heroRemain,
                  { color: budget.overBudget ? colors.danger : colors.success },
                ]}
              >
                {budget.remainingKRW < 0 ? '-' : ''}
                {formatKRW(Math.abs(budget.remainingKRW))}
              </Text>
            </View>
          </View>

          <ProgressBar
            value={budget.totalSpentKRW}
            max={Math.max(1, activeTrip.totalBudgetKRW)}
            color={budget.overBudget ? colors.danger : colors.primary}
            height={3}
          />

          <View style={styles.paceLine}>
            <Text style={styles.paceText}>오늘 지출 {formatKRW(pace.todaySpentKRW)}</Text>
            <Text style={styles.paceAllowance}>
              남은 {pace.remainingDays}일 · 하루 권장 {formatKRW(pace.dailyAllowanceKRW)}
            </Text>
          </View>

          {activeTrip.currency !== 'KRW' ? (
            <View style={styles.rateLine}>
              <Text style={styles.rateText}>
                1 {activeTrip.currency} = {activeTrip.exchangeRateToKRW}원 ·{' '}
                {formatRateTimestamp(
                  activeTrip.exchangeRateUpdatedAt ?? state.exchangeRateCache?.updatedAt
                )}
              </Text>
              <Pressable onPress={handleRefreshRate} disabled={isRefreshingRates} hitSlop={8}>
                <Text style={styles.rateRefresh}>
                  {isRefreshingRates ? '갱신 중...' : '환율 갱신'}
                </Text>
              </Pressable>
            </View>
          ) : null}
          {rateNotice ? <Text style={styles.rateNotice}>{rateNotice}</Text> : null}

          {/* Instagram-clean underline sub-tabs */}
          <View style={styles.subTabBar}>
            <Pressable
              onPress={() => setSubTab('expenses')}
              style={[styles.subTab, subTab === 'expenses' && styles.subTabActive]}
            >
              <Text style={[styles.subTabText, subTab === 'expenses' && styles.subTabTextActive]}>
                실시간 비용 ({activeTrip.expenses.length})
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setSubTab('packing')}
              style={[styles.subTab, subTab === 'packing' && styles.subTabActive]}
            >
              <Text style={[styles.subTabText, subTab === 'packing' && styles.subTabTextActive]}>
                준비물 체크 ({packedCount}/{activeTrip.packingList.length})
              </Text>
            </Pressable>
          </View>
        </Card>

        {subTab === 'expenses' ? (
          <>
            {/* Minimal Quick Expense Input */}
            <Card>
              <SectionHeader
                title="지출 빠른 기록"
                right={
                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    <Pressable onPress={() => handlePickReceipt(true)} hitSlop={6}>
                      <Text style={styles.linkText}>
                        {scanningReceipt ? '인식 중...' : '영수증 촬영'}
                      </Text>
                    </Pressable>
                    <Pressable onPress={() => handlePickReceipt(false)} hitSlop={6}>
                      <Text style={styles.mutedLink}>앨범</Text>
                    </Pressable>
                  </View>
                }
              />

              {receiptUri ? (
                <View style={styles.receiptRow}>
                  <Image source={{ uri: receiptUri }} style={styles.receiptThumb} />
                  <Text style={styles.receiptMsg} numberOfLines={2}>
                    {receiptMsg || '영수증 첨부됨'}
                  </Text>
                  <Pressable onPress={() => setReceiptUri(undefined)} hitSlop={8}>
                    <Icon name="close" size={16} color={colors.textMuted} />
                  </Pressable>
                </View>
              ) : receiptMsg ? (
                <Text style={[styles.receiptMsg, { marginBottom: 8 }]}>{receiptMsg}</Text>
              ) : null}

              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput
                    value={expTitle}
                    onChangeText={setExpTitle}
                    placeholder="항목 (예: 라멘, 택시)"
                    placeholderTextColor={colors.textMuted}
                    style={[styles.input, { flex: 1.2 }]}
                  />
                  <TextInput
                    value={expAmount}
                    onChangeText={setExpAmount}
                    placeholder={`금액 (${expCurrency})`}
                    placeholderTextColor={colors.textMuted}
                    keyboardType="decimal-pad"
                    style={[styles.input, { flex: 1 }]}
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
                  <Text style={styles.krwHint}>≈ {formatKRW(previewKRW)}</Text>
                ) : null}

                <View style={styles.quickActionRow}>
                  <Pressable
                    onPress={() => setShowExpOptions((v) => !v)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                  >
                    <Text style={styles.mutedLink}>
                      {EXPENSE_CATEGORY_LABELS[expCategory]} · {expPaidBy} ·{' '}
                      {PAY_METHODS.find((m) => m.id === expPayMethod)?.label}
                    </Text>
                    <Icon
                      name={showExpOptions ? 'chevronUp' : 'chevronDown'}
                      size={14}
                      color={colors.textMuted}
                    />
                  </Pressable>
                  <Button title="기록" size="sm" onPress={handleAddExpense} />
                </View>

                {showExpOptions ? (
                  <View style={styles.optionsBox}>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        {EXPENSE_CATS.map((c) => {
                          const active = expCategory === c;
                          return (
                            <Pressable
                              key={c}
                              onPress={() => setExpCategory(c)}
                              style={[styles.pill, active && styles.pillActive]}
                            >
                              <Text style={[styles.pillText, active && styles.pillTextActive]}>
                                {EXPENSE_CATEGORY_LABELS[c]}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </ScrollView>

                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, flex: 1 }}>
                        {(activeTrip.companions.length > 0 ? activeTrip.companions : ['나']).map(
                          (person) => {
                            const active = expPaidBy === person;
                            return (
                              <Pressable
                                key={person}
                                onPress={() => setExpPaidBy(person)}
                                style={[styles.pill, active && styles.pillActive]}
                              >
                                <Text style={[styles.pillText, active && styles.pillTextActive]}>
                                  결제: {person}
                                </Text>
                              </Pressable>
                            );
                          }
                        )}
                      </View>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        {PAY_METHODS.map((pm) => {
                          const active = expPayMethod === pm.id;
                          return (
                            <Pressable
                              key={pm.id}
                              onPress={() => setExpPayMethod(pm.id)}
                              style={[styles.pill, active && styles.pillActive]}
                            >
                              <Text style={[styles.pillText, active && styles.pillTextActive]}>
                                {pm.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>

                    {activeTrip.companions.length > 1 ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                        <Text style={styles.rateText}>정산 분배:</Text>
                        {activeTrip.companions.map((person) => {
                          const active = expSplitAmong.includes(person);
                          return (
                            <Pressable
                              key={`split_${person}`}
                              onPress={() => toggleSplitMember(person)}
                              style={[styles.pill, active && styles.pillActive]}
                            >
                              <Text style={[styles.pillText, active && styles.pillTextActive]}>
                                {person}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
            </Card>

            {/* Clean Expense List */}
            <Card style={{ borderBottomWidth: 0 }}>
              {activeTrip.expenses.length === 0 ? (
                <Text style={styles.emptyText}>아직 기록된 지출이 없어요.</Text>
              ) : (
                <View>
                  {activeTrip.expenses.map((e, idx) => (
                    <View
                      key={e.id}
                      style={[styles.listRow, idx > 0 && styles.listRowBorder]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>{e.title}</Text>
                        <Text style={styles.rowMeta}>
                          {EXPENSE_CATEGORY_LABELS[e.category]} · 결제 {e.paidBy} · {e.date}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end', marginRight: 10 }}>
                        <Text style={styles.expKRW}>{formatKRW(e.amountKRW)}</Text>
                        {e.currency !== 'KRW' ? (
                          <Text style={styles.expOrig}>
                            {formatCurrency(e.amountOriginal, e.currency)}
                          </Text>
                        ) : null}
                      </View>
                      <Pressable onPress={() => deleteExpense(e.id)} hitSlop={8}>
                        <Icon name="trash" size={14} color={colors.textMuted} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              )}

              <Button
                title="다음 단계 · 4. 정산 · 사진 정리"
                variant="secondary"
                onPress={() => {
                  setTripStage('done');
                  onNavigate('done');
                }}
                style={{ marginTop: spacing.lg }}
              />
            </Card>
          </>
        ) : (
          /* Clean Packing Checklist */
          <Card style={{ borderBottomWidth: 0 }}>
            <SectionHeader
              title={
                uncheckedEssentials > 0
                  ? `필수 준비물 ${uncheckedEssentials}개 남았어요`
                  : '필수 준비물 모두 챙겼어요'
              }
              subtitle={`전체 ${packedCount}/${activeTrip.packingList.length}개 완료`}
              right={
                <Pressable onPress={handleGeneratePacking} disabled={generatingPack} hitSlop={6}>
                  <Text style={styles.linkText}>
                    {generatingPack ? '추천 중...' : 'AI 추천 추가'}
                  </Text>
                </Pressable>
              }
            />

            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
              <TextInput
                value={packName}
                onChangeText={setPackName}
                placeholder="준비물 추가 (예: 선글라스, 목베개)"
                placeholderTextColor={colors.textMuted}
                onSubmitEditing={handleAddPacking}
                style={[styles.input, { flex: 1 }]}
              />
              <Pressable
                onPress={() => setPackEssential((v) => !v)}
                style={[styles.essBtn, packEssential && styles.essBtnOn]}
              >
                <Text style={[styles.essText, packEssential && { color: colors.danger }]}>필수</Text>
              </Pressable>
              <Button title="추가" size="sm" onPress={handleAddPacking} />
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {PACKING_CATS.map((c) => {
                  const active = packCategory === c;
                  return (
                    <Pressable
                      key={c}
                      onPress={() => setPackCategory(c)}
                      style={[styles.pill, active && styles.pillActive]}
                    >
                      <Text style={[styles.pillText, active && styles.pillTextActive]}>
                        {PACKING_CATEGORY_LABELS[c]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
              {(
                [
                  ['all', '전체'],
                  ['unpacked', '미체크만'],
                  ['essential', '필수만'],
                ] as const
              ).map(([id, label]) => {
                const active = packFilter === id;
                return (
                  <Pressable
                    key={id}
                    onPress={() => setPackFilter(id)}
                    style={[styles.pill, active && styles.pillActive]}
                  >
                    <Text style={[styles.pillText, active && styles.pillTextActive]}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>

            {PACKING_CATS.map((cat) => {
              const items = activeTrip.packingList.filter((p) => {
                if (p.category !== cat) return false;
                if (packFilter === 'unpacked') return !p.packed;
                if (packFilter === 'essential') return Boolean(p.essential);
                return true;
              });
              if (items.length === 0) return null;
              return (
                <View key={cat} style={{ marginTop: 12 }}>
                  <Text style={styles.groupHeading}>{PACKING_CATEGORY_LABELS[cat]}</Text>
                  {items.map((item, idx) => (
                    <View
                      key={item.id}
                      style={[styles.packRow, idx > 0 && styles.listRowBorder]}
                    >
                      <Pressable
                        onPress={() => togglePackingItem(item.id)}
                        style={styles.packCheckArea}
                      >
                        <View style={[styles.checkCircle, item.packed && styles.checkCircleOn]}>
                          {item.packed ? <Icon name="check" size={12} color={colors.white} /> : null}
                        </View>
                        <Text
                          style={[
                            styles.packName,
                            item.packed && {
                              textDecorationLine: 'line-through',
                              color: colors.textMuted,
                            },
                          ]}
                        >
                          {item.name}
                        </Text>
                        {item.essential && !item.packed ? (
                          <Text style={styles.essTag}>필수</Text>
                        ) : null}
                      </Pressable>
                      <Pressable onPress={() => deletePackingItem(item.id)} hitSlop={8}>
                        <Icon name="trash" size={14} color={colors.textMuted} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              );
            })}
          </Card>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { flex: 1 },
  content: { paddingBottom: 32 },
  heroRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: 12,
  },
  heroLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '500' },
  heroAmount: { color: colors.white, fontSize: 23, fontWeight: '800', marginTop: 2, letterSpacing: -0.5 },
  heroRemain: { fontSize: 17, fontWeight: '700', marginTop: 2 },
  rateLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  rateText: { color: colors.textMuted, fontSize: 11 },
  rateRefresh: { color: colors.primary, fontSize: 11, fontWeight: '600' },
  rateNotice: { color: colors.success, fontSize: 11, marginTop: 4 },
  paceLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  paceText: { color: colors.textSecondary, fontSize: 11, fontWeight: '600' },
  paceAllowance: { color: colors.primary, fontSize: 11, fontWeight: '600' },
  subTabBar: {
    flexDirection: 'row',
    marginTop: 14,
  },
  subTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  subTabActive: {
    borderBottomColor: colors.white,
  },
  subTabText: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  subTabTextActive: { color: colors.white, fontWeight: '700' },
  linkText: { color: colors.primary, fontSize: 13, fontWeight: '600' },
  mutedLink: { color: colors.textSecondary, fontSize: 12, fontWeight: '500' },
  receiptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  receiptThumb: { width: 38, height: 38, borderRadius: 6 },
  receiptMsg: { flex: 1, color: colors.primary, fontSize: 12 },
  input: {
    backgroundColor: colors.surfaceSheet,
    borderRadius: radii.sm,
    paddingHorizontal: 11,
    paddingVertical: 9,
    color: colors.text,
    fontSize: 13,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
  },
  curBtn: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.sm,
    paddingHorizontal: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  curBtnText: { color: colors.white, fontSize: 12, fontWeight: '700' },
  krwHint: { color: colors.primary, fontSize: 12, fontWeight: '600' },
  quickActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  optionsBox: { gap: 8, paddingTop: 6 },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceSheet,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
  },
  pillActive: { backgroundColor: colors.white, borderColor: colors.white },
  pillText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  pillTextActive: { color: colors.black, fontWeight: '700' },
  emptyText: { color: colors.textMuted, fontSize: 13, textAlign: 'center', paddingVertical: 20 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
  },
  listRowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.surfaceBorder,
  },
  rowTitle: { color: colors.text, fontSize: 14, fontWeight: '600' },
  rowMeta: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  expKRW: { color: colors.white, fontSize: 14, fontWeight: '700' },
  expOrig: { color: colors.textMuted, fontSize: 11 },
  essBtn: {
    paddingHorizontal: 10,
    justifyContent: 'center',
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceSheet,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
  },
  essBtnOn: { backgroundColor: colors.dangerSoft, borderColor: colors.dangerSoft },
  essText: { color: colors.textSecondary, fontSize: 12, fontWeight: '700' },
  groupHeading: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 4,
  },
  packRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
  },
  packCheckArea: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircleOn: { backgroundColor: colors.success, borderColor: colors.success },
  packName: { color: colors.text, fontSize: 13, fontWeight: '500', flexShrink: 1 },
  essTag: { color: colors.danger, fontSize: 11, fontWeight: '700' },
});
