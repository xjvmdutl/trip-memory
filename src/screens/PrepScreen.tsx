import React, { useMemo, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';
import { useApp } from '../store/AppContext';
import {
  DestinationRecommendation,
  DestinationVibe,
  PrepCategory,
  PrepStatus,
} from '../types';
import {
  analyzePrepDealsWithAI,
  recommendDestinationsWithAI,
} from '../services/ai/client';
import {
  DEFAULT_DEAL_ALERT,
  sendTestDealAlert,
  WEEKDAY_LABELS,
} from '../services/notifications/dealAlertService';
import { formatKRW, getCurrencyPreset } from '../utils/currency';
import { addDays, formatDateKey } from '../utils/date';
import { buildMapSearchUrl, buildPlaceQuery, isDomesticTrip } from '../utils/mapLinks';
import { computeTripBudgetIntelligence } from '../utils/tripAnalytics';
import { buildDealSearchLinks, PREP_CATEGORY_LABELS } from '../utils/tripDefaults';
import { AppTab, TripSwitcherBar } from '../components/TripSwitcherBar';
import { Button, Card, ProgressBar, SectionHeader, Toggle } from '../components/ui/Primitives';
import { Icon } from '../components/ui/Icons';
import { ExternalAIHandoffBar } from '../components/ExternalAIHandoffBar';

const STATUS_META: Record<PrepStatus, { label: string; color: string; next: PrepStatus }> = {
  searching: { label: '탐색', color: colors.textSecondary, next: 'watching' },
  watching: { label: '특가주시', color: colors.warning, next: 'booked' },
  booked: { label: '확정', color: colors.success, next: 'searching' },
};

const PREP_CATS: PrepCategory[] = ['flight', 'stay', 'pass', 'sim', 'insurance', 'etc'];
const TIME_PRESETS = [
  { hour: 8, minute: 0, label: '08:00' },
  { hour: 9, minute: 0, label: '09:00' },
  { hour: 12, minute: 0, label: '12:00' },
  { hour: 21, minute: 0, label: '21:00' },
];

const DAY_OPTIONS = [
  { days: 3, label: '주말 · 2박3일' },
  { days: 4, label: '3박4일' },
  { days: 6, label: '5박 이상' },
];

const BUDGET_OPTIONS = [
  { amount: 500000, label: '~50만' },
  { amount: 1000000, label: '~100만' },
  { amount: 1500000, label: '~150만' },
  { amount: 2500000, label: '여유' },
];

const VIBE_OPTIONS: Array<{ id: DestinationVibe; label: string }> = [
  { id: 'food_city', label: '맛집 · 도시' },
  { id: 'relax', label: '휴양 · 힐링' },
  { id: 'nature', label: '자연 · 풍경' },
  { id: 'budget_deal', label: '가성비 특가' },
];

export const PrepScreen: React.FC<{ onNavigate: (tab: AppTab) => void }> = ({ onNavigate }) => {
  const {
    state,
    aiConfig,
    activePersona,
    activeTrip,
    createTrip,
    addPrepItem,
    updatePrepItem,
    deletePrepItem,
    setDealBriefing,
    updateDealAlert,
    setTripStage,
  } = useApp();

  // Destination recommender (collapsed by default so screen stays clean)
  const [showDestFinder, setShowDestFinder] = useState(false);
  const [pickDays, setPickDays] = useState(4);
  const [pickBudget, setPickBudget] = useState(1000000);
  const [pickVibe, setPickVibe] = useState<DestinationVibe>('food_city');
  const [loadingDest, setLoadingDest] = useState(false);
  const [destError, setDestError] = useState<string | null>(null);
  const [destResults, setDestResults] = useState<DestinationRecommendation[]>([]);
  const [destNotice, setDestNotice] = useState<string | null>(null);

  const [showBriefingPrompt, setShowBriefingPrompt] = useState(false);
  const [focusNote, setFocusNote] = useState('');
  const [loadingAI, setLoadingAI] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [showBriefingDetail, setShowBriefingDetail] = useState(true);

  const [alertNotice, setAlertNotice] = useState<string | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [editingPrepId, setEditingPrepId] = useState<string | null>(null);
  const [cat, setCat] = useState<PrepCategory>('flight');
  const [title, setTitle] = useState('');
  const [provider, setProvider] = useState('');
  const [estimated, setEstimated] = useState('');
  const [dealPrice, setDealPrice] = useState('');
  const [dealNote, setDealNote] = useState('');

  const dealAlert = activeTrip.dealAlert ?? DEFAULT_DEAL_ALERT;
  const searchLinks = useMemo(
    () => buildDealSearchLinks(activeTrip.destination),
    [activeTrip.destination]
  );
  const domestic = useMemo(
    () => isDomesticTrip(activeTrip.country, activeTrip.currency),
    [activeTrip.country, activeTrip.currency]
  );

  const intel = useMemo(() => computeTripBudgetIntelligence(activeTrip), [activeTrip]);

  const totals = useMemo(() => {
    let estimatedTotal = 0;
    let dealTargetTotal = 0;
    let bookedTotal = 0;
    let bookedCount = 0;

    for (const item of activeTrip.prepItems) {
      estimatedTotal += item.estimatedKRW || 0;
      dealTargetTotal += item.dealPriceKRW ?? item.estimatedKRW ?? 0;
      if (item.status === 'booked') {
        bookedCount += 1;
        bookedTotal += item.actualKRW ?? item.dealPriceKRW ?? item.estimatedKRW ?? 0;
      }
    }
    return { estimatedTotal, dealTargetTotal, bookedTotal, bookedCount };
  }, [activeTrip.prepItems]);

  const handleRecommendDestinations = async () => {
    setLoadingDest(true);
    setDestError(null);
    setDestNotice(null);
    try {
      const res = await recommendDestinationsWithAI({
        config: aiConfig,
        state,
        persona: activePersona,
        days: pickDays,
        budgetKRW: pickBudget,
        vibe: pickVibe,
      });
      setDestResults(res.recommendations);
    } catch (err) {
      setDestError(err instanceof Error ? err.message : '여행지 추천에 실패했습니다.');
    } finally {
      setLoadingDest(false);
    }
  };

  const handleStartRecommendedTrip = (rec: DestinationRecommendation) => {
    const startDate = addDays(formatDateKey(), 14);
    const endDate = addDays(startDate, Math.max(1, rec.recommendedNights));
    const liveRate =
      rec.currency === 'KRW'
        ? 1
        : state.exchangeRateCache?.ratesToKRW?.[rec.currency] ??
          getCurrencyPreset(rec.currency).defaultRateToKRW;

    const created = createTrip({
      title: `${rec.destination} ${rec.recommendedNights}박 ${rec.recommendedNights + 1}일`,
      destination: rec.destination,
      country: rec.country,
      startDate,
      endDate,
      currency: rec.currency,
      exchangeRateToKRW: liveRate,
      totalBudgetKRW: rec.estimatedTotalKRW,
      companions: activeTrip.companions,
      styleNote: rec.bestFor,
    });

    if (rec.flightEstimateKRW > 0) {
      addPrepItem(
        {
          category: 'flight',
          title: `${rec.destination} 왕복 항공권`,
          estimatedKRW: rec.flightEstimateKRW,
          dealPriceKRW: Math.round(rec.flightEstimateKRW * 0.85),
          isHotDeal: true,
          dealNote: rec.dealHighlight,
          status: 'watching',
        },
        created.id
      );
    }
    if (rec.stayEstimateKRW > 0) {
      addPrepItem(
        {
          category: 'stay',
          title: `${rec.destination} 추천 숙소 (${rec.recommendedNights}박)`,
          estimatedKRW: rec.stayEstimateKRW,
          status: 'searching',
        },
        created.id
      );
    }

    setShowDestFinder(false);
    setDestNotice(`"${rec.destination}" 여행을 새로 시작했어요! 아래에서 항공·숙소 특가를 확인해보세요.`);
  };

  const handleRunDealBriefing = async () => {
    setLoadingAI(true);
    setAiError(null);
    try {
      const res = await analyzePrepDealsWithAI({
        config: aiConfig,
        state,
        trip: activeTrip,
        persona: activePersona,
        focusNote: focusNote.trim() || undefined,
      });
      setDealBriefing(res.briefing);
      setShowBriefingDetail(true);
      if (res.suggestedPrepItems.length > 0 && activeTrip.prepItems.length <= 2) {
        const existingTitles = new Set(activeTrip.prepItems.map((p) => p.title.toLowerCase()));
        for (const item of res.suggestedPrepItems) {
          if (!existingTitles.has(item.title.toLowerCase())) {
            const { id: _ignore, ...rest } = item;
            addPrepItem(rest);
          }
        }
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : '특가 브리핑 생성에 실패했습니다.');
    } finally {
      setLoadingAI(false);
    }
  };

  const handleToggleAlert = async (enabled: boolean) => {
    const res = await updateDealAlert({ enabled });
    setAlertNotice(res.message);
  };

  const handleToggleWeekday = async (day: number) => {
    const has = dealAlert.weekdays.includes(day);
    const next = has
      ? dealAlert.weekdays.filter((d) => d !== day)
      : [...dealAlert.weekdays, day];
    if (next.length === 0) return;
    const res = await updateDealAlert({ cadence: 'weekly', weekdays: next });
    setAlertNotice(res.message);
  };

  const handleSendTestAlert = async () => {
    const res = await sendTestDealAlert(activeTrip, activePersona);
    setAlertNotice(res.message);
  };

  const handleAddPrepItem = () => {
    if (!title.trim()) {
      Alert.alert('항목명 입력', '항목 이름을 입력해주세요.');
      return;
    }
    const estNum = Number(estimated.replace(/,/g, '')) || 0;
    const dealNum = Number(dealPrice.replace(/,/g, '')) || 0;
    addPrepItem({
      category: cat,
      title: title.trim(),
      provider: provider.trim() || undefined,
      estimatedKRW: estNum,
      dealPriceKRW: dealNum > 0 ? dealNum : undefined,
      isHotDeal: dealNum > 0 && dealNum < estNum,
      dealNote: dealNote.trim() || undefined,
      status: 'searching',
    });
    setTitle('');
    setProvider('');
    setEstimated('');
    setDealPrice('');
    setDealNote('');
    setShowAddForm(false);
  };

  const openPlaceOnMap = (placeTitle: string) => {
    const q = buildPlaceQuery(activeTrip.destination, placeTitle);
    const provider = domestic ? 'naver' : 'google';
    Linking.openURL(buildMapSearchUrl(provider, q));
  };

  const briefing = activeTrip.dealBriefing;
  const alertScheduleLabel = dealAlert.enabled
    ? dealAlert.cadence === 'daily'
      ? `매일 ${String(dealAlert.hour).padStart(2, '0')}:${String(dealAlert.minute).padStart(2, '0')}`
      : `${dealAlert.weekdays
          .map((d) => WEEKDAY_LABELS.find((w) => w.day === d)?.label ?? '')
          .join('·')} ${String(dealAlert.hour).padStart(2, '0')}:${String(dealAlert.minute).padStart(2, '0')}`
    : '화·목 항공 특가 타이밍에 알림 받기';

  return (
    <View style={styles.root}>
      <TripSwitcherBar currentStage="prep" onNavigateTab={onNavigate} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Minimal 1-line Destination Recommender */}
        <Card>
          <Pressable
            onPress={() => setShowDestFinder((v) => !v)}
            style={styles.finderToggleRow}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.alertTitle}>어디로 갈지 아직 고민이라면?</Text>
              <Text style={styles.alertSub}>기간 · 예산 · 분위기만 고르면 3곳 추천</Text>
            </View>
            <Icon
              name={showDestFinder ? 'chevronUp' : 'chevronDown'}
              size={16}
              color={colors.textMuted}
            />
          </Pressable>

          {destNotice ? <Text style={styles.noticeText}>{destNotice}</Text> : null}

          {showDestFinder ? (
            <View style={styles.finderBody}>
              <View style={styles.finderGroup}>
                <Text style={styles.finderLabel}>기간</Text>
                <View style={styles.finderPills}>
                  {DAY_OPTIONS.map((opt) => {
                    const active = pickDays === opt.days;
                    return (
                      <Pressable
                        key={opt.days}
                        onPress={() => setPickDays(opt.days)}
                        style={[styles.pill, active && styles.pillActive]}
                      >
                        <Text style={[styles.pillText, active && styles.pillTextActive]}>
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.finderGroup}>
                <Text style={styles.finderLabel}>1인 예산</Text>
                <View style={styles.finderPills}>
                  {BUDGET_OPTIONS.map((opt) => {
                    const active = pickBudget === opt.amount;
                    return (
                      <Pressable
                        key={opt.amount}
                        onPress={() => setPickBudget(opt.amount)}
                        style={[styles.pill, active && styles.pillActive]}
                      >
                        <Text style={[styles.pillText, active && styles.pillTextActive]}>
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.finderGroup}>
                <Text style={styles.finderLabel}>분위기</Text>
                <View style={styles.finderPills}>
                  {VIBE_OPTIONS.map((opt) => {
                    const active = pickVibe === opt.id;
                    return (
                      <Pressable
                        key={opt.id}
                        onPress={() => setPickVibe(opt.id)}
                        style={[styles.pill, active && styles.pillActive]}
                      >
                        <Text style={[styles.pillText, active && styles.pillTextActive]}>
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <Button
                title="내 스타일로 여행지 3곳 추천받기"
                size="sm"
                loading={loadingDest}
                onPress={handleRecommendDestinations}
              />
              {destError ? <Text style={styles.errorText}>{destError}</Text> : null}

              {destResults.length > 0 ? (
                <View style={{ marginTop: 4 }}>
                  {destResults.map((rec, idx) => (
                    <View
                      key={rec.id}
                      style={[styles.destRow, idx > 0 && styles.listRowBorder]}
                    >
                      <View style={styles.destTop}>
                        <Text style={styles.destTitle}>
                          {rec.destination}{' '}
                          <Text style={styles.destCountry}>{rec.country}</Text>
                        </Text>
                        <Text style={styles.destPrice}>약 {formatKRW(rec.estimatedTotalKRW)}</Text>
                      </View>
                      <Text style={styles.destDeal}>
                        {rec.dealHighlight} · 항공 {formatKRW(rec.flightEstimateKRW)} / 숙소{' '}
                        {formatKRW(rec.stayEstimateKRW)}
                      </Text>
                      <Text style={styles.destReason}>{rec.reason}</Text>
                      <View style={styles.destFooter}>
                        <Text style={styles.destBestFor}>{rec.bestFor}</Text>
                        <Pressable
                          onPress={() => handleStartRecommendedTrip(rec)}
                          hitSlop={6}
                        >
                          <Text style={styles.linkText}>이곳으로 여행 시작 ›</Text>
                        </Pressable>
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}
        </Card>

        {/* Minimal 3-stat strip */}
        <Card>
          <View style={styles.kpiStrip}>
            <View style={styles.kpiCol}>
              <Text style={styles.kpiLabel}>일반 예상</Text>
              <Text style={styles.kpiVal}>{formatKRW(totals.estimatedTotal)}</Text>
            </View>
            <View style={styles.kpiDivider} />
            <View style={styles.kpiCol}>
              <Text style={styles.kpiLabel}>특가 목표</Text>
              <Text style={[styles.kpiVal, { color: colors.warning }]}>
                {formatKRW(totals.dealTargetTotal)}
              </Text>
            </View>
            <View style={styles.kpiDivider} />
            <View style={styles.kpiCol}>
              <Text style={styles.kpiLabel}>확정 ({totals.bookedCount}/{activeTrip.prepItems.length})</Text>
              <Text style={[styles.kpiVal, { color: colors.success }]}>
                {formatKRW(totals.bookedTotal)}
              </Text>
            </View>
          </View>
          <View style={{ marginTop: 14 }}>
            <ProgressBar
              value={totals.bookedCount}
              max={Math.max(1, activeTrip.prepItems.length)}
              color={colors.success}
              height={3}
            />
          </View>
          <View style={styles.projectionLine}>
            <Text style={styles.projectionText}>
              준비 + 일정 예상 총액 {formatKRW(intel.projectedTotalKRW)}
            </Text>
            <Text
              style={[
                styles.projectionDelta,
                { color: intel.projectedOverBudget ? colors.danger : colors.success },
              ]}
            >
              {intel.projectedOverBudget
                ? `예산 +${formatKRW(intel.projectedTotalKRW - activeTrip.totalBudgetKRW)} 초과`
                : `예산 내 ${formatKRW(activeTrip.totalBudgetKRW - intel.projectedTotalKRW)} 여유`}
            </Text>
          </View>
        </Card>

        {/* Clean Prep List */}
        <Card>
          <SectionHeader
            title="항공 · 숙소 · 예약"
            subtitle="상태를 눌러 탐색 → 특가주시 → 확정"
            right={
              <Pressable onPress={() => setShowAddForm((v) => !v)} hitSlop={6}>
                <Text style={styles.linkText}>{showAddForm ? '닫기' : '+ 추가'}</Text>
              </Pressable>
            }
          />

          {showAddForm ? (
            <View style={styles.formBox}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {PREP_CATS.map((c) => {
                    const active = cat === c;
                    return (
                      <Pressable
                        key={c}
                        onPress={() => setCat(c)}
                        style={[styles.pill, active && styles.pillActive]}
                      >
                        <Text style={[styles.pillText, active && styles.pillTextActive]}>
                          {PREP_CATEGORY_LABELS[c]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="항목명 (예: 인천-도쿄 왕복, 시부야 호텔)"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
              />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  value={estimated}
                  onChangeText={setEstimated}
                  placeholder="예상가 (원)"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                  style={[styles.input, { flex: 1 }]}
                />
                <TextInput
                  value={dealPrice}
                  onChangeText={setDealPrice}
                  placeholder="특가 목표 (원)"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                  style={[styles.input, { flex: 1 }]}
                />
              </View>
              <TextInput
                value={dealNote}
                onChangeText={setDealNote}
                placeholder="메모 / 특가 조건 (선택)"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
              />
              <Button title="저장" size="sm" onPress={handleAddPrepItem} />
            </View>
          ) : null}

          <View>
            {activeTrip.prepItems.map((item, idx) => {
              const st = STATUS_META[item.status];
              const isEditing = editingPrepId === item.id;
              return (
                <View key={item.id} style={idx > 0 ? styles.listRowBorder : undefined}>
                  <View style={styles.listRow}>
                    <Pressable
                      onPress={() => setEditingPrepId(isEditing ? null : item.id)}
                      style={{ flex: 1, gap: 3 }}
                    >
                      <View style={styles.rowTop}>
                        <Text style={styles.catTag}>{PREP_CATEGORY_LABELS[item.category]}</Text>
                        <Text style={styles.rowTitle} numberOfLines={1}>
                          {item.title}
                        </Text>
                      </View>
                      <View style={styles.rowPrices}>
                        <Text style={styles.priceMuted}>
                          {item.actualKRW
                            ? `확정 ${formatKRW(item.actualKRW)}`
                            : formatKRW(item.estimatedKRW)}
                        </Text>
                        {item.dealPriceKRW && item.status !== 'booked' ? (
                          <Text style={styles.priceDeal}>특가 {formatKRW(item.dealPriceKRW)}</Text>
                        ) : null}
                        {item.category === 'stay' || item.category === 'flight' ? (
                          <Pressable
                            onPress={() => openPlaceOnMap(item.title)}
                            style={styles.inlineMapBtn}
                            hitSlop={6}
                          >
                            <Icon name="mapPin" size={12} color={colors.primary} />
                            <Text style={styles.inlineMapText}>지도</Text>
                          </Pressable>
                        ) : null}
                      </View>
                      {item.dealNote ? (
                        <Text style={styles.rowNote} numberOfLines={1}>
                          {item.dealNote}
                        </Text>
                      ) : null}
                      {item.memo ? (
                        <Text style={styles.rowMemo} numberOfLines={1}>
                          메모: {item.memo}
                        </Text>
                      ) : null}
                    </Pressable>

                    <View style={styles.rowRight}>
                      <Pressable
                        onPress={() => updatePrepItem(item.id, { status: st.next })}
                        hitSlop={6}
                      >
                        <Text style={[styles.statusLink, { color: st.color }]}>{st.label}</Text>
                      </Pressable>
                      <Pressable onPress={() => deletePrepItem(item.id)} hitSlop={8}>
                        <Icon name="trash" size={14} color={colors.textMuted} />
                      </Pressable>
                    </View>
                  </View>

                  {isEditing ? (
                    <View style={styles.inlineEditBox}>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TextInput
                          value={item.actualKRW ? String(item.actualKRW) : ''}
                          onChangeText={(v) => {
                            const n = Number(v.replace(/,/g, ''));
                            updatePrepItem(item.id, {
                              actualKRW: n > 0 ? Math.round(n) : undefined,
                            });
                          }}
                          placeholder="실제 확정가 (원)"
                          placeholderTextColor={colors.textMuted}
                          keyboardType="numeric"
                          style={[styles.input, { flex: 1 }]}
                        />
                        <TextInput
                          value={item.memo ?? ''}
                          onChangeText={(memo) => updatePrepItem(item.id, { memo })}
                          placeholder="예약번호 · 메모"
                          placeholderTextColor={colors.textMuted}
                          style={[styles.input, { flex: 1.4 }]}
                        />
                      </View>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>

          {/* Minimal quick search row */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 14 }}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {searchLinks.map((lnk) => (
                <Pressable
                  key={lnk.label}
                  onPress={() => Linking.openURL(lnk.url)}
                  style={styles.quickSearchChip}
                >
                  <Text style={styles.quickSearchText}>{lnk.label}</Text>
                  <Icon name="externalLink" size={11} color={colors.textMuted} />
                </Pressable>
              ))}
            </View>
          </ScrollView>
        </Card>

        {/* Flight & Stay Deal Check Reminder (1-line toggle, expands cleanly when ON) */}
        <Card>
          <View style={styles.alertHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.alertTitle}>항공 · 숙소 특가 체크 알림</Text>
              <Text style={styles.alertSub}>{alertScheduleLabel}</Text>
            </View>
            <Toggle value={dealAlert.enabled} onValueChange={handleToggleAlert} />
          </View>

          {dealAlert.enabled ? (
            <View style={styles.alertConfig}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <Pressable
                  onPress={async () => {
                    const res = await updateDealAlert({ cadence: 'weekly' });
                    setAlertNotice(res.message);
                  }}
                  style={[styles.pill, dealAlert.cadence === 'weekly' && styles.pillActive]}
                >
                  <Text
                    style={[
                      styles.pillText,
                      dealAlert.cadence === 'weekly' && styles.pillTextActive,
                    ]}
                  >
                    요일별
                  </Text>
                </Pressable>
                <Pressable
                  onPress={async () => {
                    const res = await updateDealAlert({ cadence: 'daily' });
                    setAlertNotice(res.message);
                  }}
                  style={[styles.pill, dealAlert.cadence === 'daily' && styles.pillActive]}
                >
                  <Text
                    style={[
                      styles.pillText,
                      dealAlert.cadence === 'daily' && styles.pillTextActive,
                    ]}
                  >
                    매일
                  </Text>
                </Pressable>
              </View>

              {dealAlert.cadence === 'weekly' ? (
                <View style={styles.weekdayRow}>
                  {WEEKDAY_LABELS.map((w) => {
                    const active = dealAlert.weekdays.includes(w.day);
                    return (
                      <Pressable
                        key={w.day}
                        onPress={() => handleToggleWeekday(w.day)}
                        style={[styles.dayCircle, active && styles.dayCircleActive]}
                      >
                        <Text style={[styles.dayCircleText, active && styles.dayCircleTextActive]}>
                          {w.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              <View style={styles.timeRow}>
                {TIME_PRESETS.map((tp) => {
                  const active = dealAlert.hour === tp.hour && dealAlert.minute === tp.minute;
                  return (
                    <Pressable
                      key={tp.label}
                      onPress={async () => {
                        const res = await updateDealAlert({ hour: tp.hour, minute: tp.minute });
                        setAlertNotice(res.message);
                      }}
                      style={[styles.pill, active && styles.pillActive]}
                    >
                      <Text style={[styles.pillText, active && styles.pillTextActive]}>
                        {tp.label}
                      </Text>
                    </Pressable>
                  );
                })}
                <Pressable onPress={handleSendTestAlert} style={{ marginLeft: 'auto' }} hitSlop={6}>
                  <Text style={styles.linkText}>테스트 알림</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {alertNotice ? <Text style={styles.noticeText}>{alertNotice}</Text> : null}
        </Card>

        {/* AI Price & Deal Briefing */}
        <Card style={{ borderBottomWidth: 0 }}>
          <SectionHeader
            title="AI 시세 · 특가 브리핑"
            subtitle={`${activePersona.name}의 가격·타이밍 요약`}
            right={
              <Pressable onPress={() => setShowBriefingPrompt((v) => !v)} hitSlop={6}>
                <Text style={styles.mutedLink}>{showBriefingPrompt ? '접기' : '조건 입력'}</Text>
              </Pressable>
            }
          />

          {showBriefingPrompt ? (
            <TextInput
              value={focusNote}
              onChangeText={setFocusNote}
              placeholder="예: 2인 가성비 숙소 지역 비교, 수하물 포함 항공"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { marginBottom: 8 }]}
            />
          ) : null}

          <Button
            title={briefing ? '시세 · 특가 다시 분석' : 'AI 시세 · 특가 분석'}
            onPress={handleRunDealBriefing}
            loading={loadingAI}
          />
          {aiError ? <Text style={styles.errorText}>{aiError}</Text> : null}

          {briefing ? (
            <View style={styles.briefingWrap}>
              <Text style={styles.briefingSummary}>{briefing.summary}</Text>

              <View style={styles.specList}>
                <View style={styles.specRow}>
                  <Text style={styles.specKey}>항공</Text>
                  <Text style={styles.specVal}>{briefing.flightRange}</Text>
                </View>
                <View style={styles.specRow}>
                  <Text style={styles.specKey}>숙소</Text>
                  <Text style={styles.specVal}>{briefing.stayRange}</Text>
                </View>
                <View style={styles.specRow}>
                  <Text style={styles.specKey}>식비</Text>
                  <Text style={styles.specVal}>{briefing.dailyFoodBudget}</Text>
                </View>
              </View>

              {briefing.recommendedAreas && briefing.recommendedAreas.length > 0 ? (
                <View style={styles.areaSection}>
                  <Text style={styles.areaHeading}>숙소 추천 권역</Text>
                  {briefing.recommendedAreas.map((area, idx) => (
                    <View
                      key={area.name}
                      style={[styles.areaRow, idx > 0 && styles.listRowBorder]}
                    >
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <Text style={styles.areaName}>{area.name}</Text>
                          <Text style={styles.areaPrice}>{area.avgNightKRW}</Text>
                        </View>
                        <Text style={styles.areaVibe}>{area.vibe}</Text>
                        <Text style={styles.areaPros}>+ {area.pros}</Text>
                        {area.cons ? <Text style={styles.areaCons}>- {area.cons}</Text> : null}
                      </View>
                      <Pressable
                        onPress={() => openPlaceOnMap(area.name)}
                        style={styles.inlineMapBtn}
                        hitSlop={6}
                      >
                        <Icon name="mapPin" size={12} color={colors.primary} />
                        <Text style={styles.inlineMapText}>지도</Text>
                      </Pressable>
                    </View>
                  ))}
                </View>
              ) : null}

              <Pressable
                onPress={() => setShowBriefingDetail((v) => !v)}
                style={styles.detailToggle}
              >
                <Text style={styles.mutedLink}>
                  {showBriefingDetail ? '특가 · 절약 팁 접기' : '특가 · 절약 팁 보기'}
                </Text>
                <Icon
                  name={showBriefingDetail ? 'chevronUp' : 'chevronDown'}
                  size={14}
                  color={colors.textMuted}
                />
              </Pressable>

              {showBriefingDetail ? (
                <View style={{ gap: 6 }}>
                  {[...briefing.bestTimingTips, ...briefing.moneySavingTips].map((tip, i) => (
                    <Text key={i} style={styles.tipLine}>
                      · {tip}
                    </Text>
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}

          <ExternalAIHandoffBar
            taskTitle={`${activeTrip.destination} 항공·숙소 특가 분석`}
            taskInstruction={`${activeTrip.destination} (${activeTrip.startDate}~${activeTrip.endDate}, ${activeTrip.companions.length}명) 여행의 항공권·숙소 시세와 특가 타이밍, 절약 팁을 알려줘.`}
          />

          <Button
            title="다음 단계 · 2. 여행 계획"
            variant="secondary"
            onPress={() => {
              setTripStage('plan');
              onNavigate('plan');
            }}
            style={{ marginTop: spacing.lg }}
          />
        </Card>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { flex: 1 },
  content: { paddingBottom: 32 },
  kpiStrip: { flexDirection: 'row', alignItems: 'center' },
  kpiCol: { flex: 1, alignItems: 'center' },
  kpiDivider: { width: StyleSheet.hairlineWidth, height: 28, backgroundColor: colors.surfaceBorder },
  kpiLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '500' },
  kpiVal: { color: colors.white, fontSize: 14, fontWeight: '700', marginTop: 3 },
  linkText: { color: colors.primary, fontSize: 13, fontWeight: '600' },
  mutedLink: { color: colors.textSecondary, fontSize: 12, fontWeight: '500' },
  formBox: { gap: 8, marginBottom: spacing.md, paddingBottom: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.surfaceBorder },
  input: {
    backgroundColor: colors.surfaceSheet,
    borderRadius: radii.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 13,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
  },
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
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    gap: 12,
  },
  listRowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.surfaceBorder,
  },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  catTag: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
  rowTitle: { color: colors.text, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  rowPrices: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 1 },
  priceMuted: { color: colors.textSecondary, fontSize: 12 },
  priceDeal: { color: colors.warning, fontSize: 12, fontWeight: '600' },
  inlineMapBtn: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  inlineMapText: { color: colors.primary, fontSize: 12, fontWeight: '600' },
  rowNote: { color: colors.textMuted, fontSize: 11 },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  statusLink: { fontSize: 12, fontWeight: '700' },
  quickSearchChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceSheet,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
  },
  quickSearchText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  alertHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  alertTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  alertSub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  alertConfig: { marginTop: 12, gap: 10 },
  weekdayRow: { flexDirection: 'row', justifyContent: 'space-between' },
  dayCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceSheet,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
  },
  dayCircleActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  dayCircleText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  dayCircleTextActive: { color: colors.white, fontWeight: '700' },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  noticeText: { color: colors.primary, fontSize: 12, marginTop: 8, lineHeight: 17 },
  errorText: { color: colors.danger, fontSize: 12, marginTop: 8 },
  briefingWrap: { marginTop: 14, gap: 12 },
  briefingSummary: { color: colors.text, fontSize: 13, lineHeight: 20 },
  specList: { gap: 6 },
  specRow: { flexDirection: 'row', gap: 10 },
  specKey: { color: colors.textMuted, fontSize: 12, fontWeight: '700', width: 32 },
  specVal: { color: colors.textSecondary, fontSize: 12, flex: 1, lineHeight: 18 },
  detailToggle: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tipLine: { color: colors.textSecondary, fontSize: 12, lineHeight: 18 },
  finderToggleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  finderBody: { marginTop: 14, gap: 12 },
  finderGroup: { gap: 6 },
  finderLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
  finderPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  destRow: { paddingVertical: 12, gap: 4 },
  destTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  destTitle: { color: colors.white, fontSize: 15, fontWeight: '700' },
  destCountry: { color: colors.textMuted, fontSize: 12, fontWeight: '500' },
  destPrice: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  destDeal: { color: colors.warning, fontSize: 11, fontWeight: '600' },
  destReason: { color: colors.textSecondary, fontSize: 12, lineHeight: 18 },
  destFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  destBestFor: { color: colors.textMuted, fontSize: 11 },
  projectionLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  projectionText: { color: colors.textMuted, fontSize: 11 },
  projectionDelta: { fontSize: 11, fontWeight: '700' },
  rowMemo: { color: colors.primary, fontSize: 11 },
  inlineEditBox: { paddingBottom: 12 },
  areaSection: { gap: 4, marginTop: 4 },
  areaHeading: { color: colors.textSecondary, fontSize: 12, fontWeight: '700', marginBottom: 2 },
  areaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 8,
    gap: 10,
  },
  areaName: { color: colors.white, fontSize: 13, fontWeight: '700' },
  areaPrice: { color: colors.primary, fontSize: 11, fontWeight: '600' },
  areaVibe: { color: colors.textSecondary, fontSize: 11 },
  areaPros: { color: colors.success, fontSize: 11, lineHeight: 16 },
  areaCons: { color: colors.textMuted, fontSize: 11, lineHeight: 16 },
});
