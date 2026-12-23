import { PhotoShade } from '../components/ui/PhotoShade';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Image,
  ImageBackground,
  Linking,
  Modal,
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
  PrepItem,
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
import { addDays, formatDateKey, formatShortDate, getTripNightsAndDays } from '../utils/date';
import { buildMapSearchUrl, buildPlaceQuery, isDomesticTrip } from '../utils/mapLinks';
import { computeTripBudgetIntelligence } from '../utils/tripAnalytics';
import { buildDealSearchLinks, PREP_CATEGORY_LABELS } from '../utils/tripDefaults';
import {
  getCategoryPhoto,
  getDestinationPhoto,
  QUICK_DISCOVER_SPOTS,
  QuickDiscoverSpot,
} from '../utils/travelPhotos';
import { AppTab, TripSwitcherBar } from '../components/TripSwitcherBar';
import { Button, ProgressBar, Toggle } from '../components/ui/Primitives';
import { Icon } from '../components/ui/Icons';

const STATUS_META: Record<PrepStatus, { label: string; color: string; bg: string; next: PrepStatus }> = {
  searching: { label: '탐색', color: colors.textSecondary, bg: colors.surfaceMuted, next: 'watching' },
  watching: { label: '특가주시', color: colors.warning, bg: colors.warningSoft, next: 'booked' },
  booked: { label: '확정', color: colors.success, bg: colors.successSoft, next: 'searching' },
};

const PREP_CATS: PrepCategory[] = ['flight', 'stay', 'pass', 'sim', 'insurance', 'etc'];
const TIME_PRESETS = [
  { hour: 8, minute: 0, label: '08:00' },
  { hour: 9, minute: 0, label: '09:00' },
  { hour: 12, minute: 0, label: '12:00' },
  { hour: 21, minute: 0, label: '21:00' },
];

const DAY_OPTIONS = [
  { days: 3, label: '2박3일' },
  { days: 4, label: '3박4일' },
  { days: 6, label: '5박+' },
];

const BUDGET_OPTIONS = [
  { amount: 500000, label: '~50만' },
  { amount: 1000000, label: '~100만' },
  { amount: 1500000, label: '~150만' },
  { amount: 2500000, label: '여유' },
];

const VIBE_OPTIONS: Array<{ id: DestinationVibe; label: string }> = [
  { id: 'food_city', label: '맛집·도시' },
  { id: 'relax', label: '휴양·힐링' },
  { id: 'nature', label: '자연·풍경' },
  { id: 'budget_deal', label: '가성비' },
];

type PrepSheet = null | 'briefing' | 'alert' | 'add' | 'discover' | 'editItem';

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
  } = useApp();

  const [sheet, setSheet] = useState<PrepSheet>(null);
  const [selectedItem, setSelectedItem] = useState<PrepItem | null>(null);

  // AI Briefing
  const [loadingAI, setLoadingAI] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // AI Destination finder
  const [pickDays, setPickDays] = useState(4);
  const [pickBudget, setPickBudget] = useState(1000000);
  const [pickVibe, setPickVibe] = useState<DestinationVibe>('food_city');
  const [loadingDest, setLoadingDest] = useState(false);
  const [destResults, setDestResults] = useState<DestinationRecommendation[]>([]);

  // Alert notice
  const [alertNotice, setAlertNotice] = useState<string | null>(null);

  // Add prep form
  const [cat, setCat] = useState<PrepCategory>('flight');
  const [title, setTitle] = useState('');
  const [estimated, setEstimated] = useState('');
  const [dealPrice, setDealPrice] = useState('');
  const [dealNote, setDealNote] = useState('');

  const dur = useMemo(
    () => getTripNightsAndDays(activeTrip.startDate, activeTrip.endDate),
    [activeTrip.startDate, activeTrip.endDate]
  );
  const heroPhoto = useMemo(
    () => getDestinationPhoto(activeTrip.destination, activeTrip.country),
    [activeTrip.destination, activeTrip.country]
  );
  const domestic = useMemo(
    () => isDomesticTrip(activeTrip.country, activeTrip.currency),
    [activeTrip.country, activeTrip.currency]
  );
  const searchLinks = useMemo(
    () => buildDealSearchLinks(activeTrip.destination),
    [activeTrip.destination]
  );
  const intel = useMemo(() => computeTripBudgetIntelligence(activeTrip), [activeTrip]);

  const bookedCount = useMemo(
    () => activeTrip.prepItems.filter((p) => p.status === 'booked').length,
    [activeTrip.prepItems]
  );

  const dealAlert = activeTrip.dealAlert ?? DEFAULT_DEAL_ALERT;
  const briefing = activeTrip.dealBriefing;

  const openPlaceOnMap = (placeTitle: string) => {
    const q = buildPlaceQuery(activeTrip.destination, placeTitle);
    Linking.openURL(buildMapSearchUrl(domestic ? 'naver' : 'google', q));
  };

  const startSpotTrip = (spot: {
    destination: string;
    country: string;
    currency: string;
    nights: number;
    budgetKRW: number;
    flightKRW: number;
    stayKRW: number;
    tag: string;
    blurb: string;
  }) => {
    const startDate = addDays(formatDateKey(), 14);
    const endDate = addDays(startDate, Math.max(1, spot.nights));
    const liveRate =
      spot.currency === 'KRW'
        ? 1
        : state.exchangeRateCache?.ratesToKRW?.[spot.currency] ??
          getCurrencyPreset(spot.currency).defaultRateToKRW;

    const created = createTrip({
      title: `${spot.destination} ${spot.nights}박 ${spot.nights + 1}일`,
      destination: spot.destination,
      country: spot.country,
      startDate,
      endDate,
      currency: spot.currency,
      exchangeRateToKRW: liveRate,
      totalBudgetKRW: spot.budgetKRW,
      companions: activeTrip.companions,
      styleNote: spot.blurb,
    });

    if (spot.flightKRW > 0) {
      addPrepItem(
        {
          category: 'flight',
          title: `${spot.destination} 왕복 항공권`,
          estimatedKRW: spot.flightKRW,
          dealPriceKRW: Math.round(spot.flightKRW * 0.85),
          isHotDeal: true,
          dealNote: spot.tag,
          status: 'watching',
        },
        created.id
      );
    }
    if (spot.stayKRW > 0) {
      addPrepItem(
        {
          category: 'stay',
          title: `${spot.destination} 숙소 (${spot.nights}박)`,
          estimatedKRW: spot.stayKRW,
          status: 'searching',
        },
        created.id
      );
    }
    setSheet(null);
  };

  const handleRunBriefing = async () => {
    setLoadingAI(true);
    setAiError(null);
    try {
      const res = await analyzePrepDealsWithAI({
        config: aiConfig,
        state,
        trip: activeTrip,
        persona: activePersona,
      });
      setDealBriefing(res.briefing);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : '분석에 실패했어요.');
    } finally {
      setLoadingAI(false);
    }
  };

  const handleRecommendDestinations = async () => {
    setLoadingDest(true);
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
    } finally {
      setLoadingDest(false);
    }
  };

  const handleAddPrep = () => {
    if (!title.trim()) {
      Alert.alert('입력 필요', '항목 이름을 입력해주세요.');
      return;
    }
    const estNum = Number(estimated.replace(/,/g, '')) || 0;
    const dealNum = Number(dealPrice.replace(/,/g, '')) || 0;
    addPrepItem({
      category: cat,
      title: title.trim(),
      estimatedKRW: estNum,
      dealPriceKRW: dealNum > 0 ? dealNum : undefined,
      isHotDeal: dealNum > 0 && dealNum < estNum,
      dealNote: dealNote.trim() || undefined,
      status: 'searching',
    });
    setTitle('');
    setEstimated('');
    setDealPrice('');
    setDealNote('');
    setSheet(null);
  };

  const liveSelectedItem = selectedItem
    ? activeTrip.prepItems.find((p) => p.id === selectedItem.id) ?? null
    : null;

  return (
    <View style={styles.root}>
      <TripSwitcherBar currentStage="prep" onNavigateTab={onNavigate} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Instagram-style Visual Cover Card */}
        <View style={styles.sectionPad}>
          <ImageBackground
            source={{ uri: heroPhoto }}
            style={styles.heroCard}
            imageStyle={styles.heroImg}
          >
            <PhotoShade />
            <View style={styles.heroScrim}>
              <View style={styles.heroTopRow}>
                <View style={styles.heroGlassPill}>
                  <Text style={styles.heroPillText}>
                    {activeTrip.country} · {dur.label}
                  </Text>
                </View>
                <View style={styles.heroGlassPill}>
                  <Text style={styles.heroPillText}>
                    {formatShortDate(activeTrip.startDate)} – {formatShortDate(activeTrip.endDate)}
                  </Text>
                </View>
              </View>

              <View style={{ gap: 6 }}>
                <Text style={styles.heroCity}>{activeTrip.destination}</Text>
                <Text style={styles.heroSub}>
                  예산 {formatKRW(activeTrip.totalBudgetKRW)} · 예상{' '}
                  {formatKRW(intel.projectedTotalKRW)}
                </Text>
                <ProgressBar
                  value={intel.projectedTotalKRW}
                  max={Math.max(1, activeTrip.totalBudgetKRW)}
                  color={intel.projectedTotalKRW > activeTrip.totalBudgetKRW ? colors.warning : colors.accent}
                  height={4}
                />
              </View>
            </View>
          </ImageBackground>

          {/* 3 Super-Simple Visual Action Buttons */}
          <View style={styles.quickActionBar}>
            <Pressable
              onPress={() => setSheet('briefing')}
              style={styles.quickActionBtn}
            >
              <Icon name="sparkles" size={18} color={colors.primary} />
              <Text style={styles.quickActionText}>특가 정보</Text>
            </Pressable>
            <Pressable
              onPress={() => setSheet('alert')}
              style={styles.quickActionBtn}
            >
              <Icon
                name="bell"
                size={18}
                color={dealAlert.enabled ? colors.success : colors.textSecondary}
              />
              <Text style={styles.quickActionText}>
                {dealAlert.enabled ? '알림 ON' : '특가 알림'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setSheet('add')}
              style={styles.quickActionBtn}
            >
              <Icon name="plus" size={18} color={colors.white} />
              <Text style={styles.quickActionText}>항목 추가</Text>
            </Pressable>
          </View>
        </View>

        {/* Visual Prep Feed Cards */}
        <View style={styles.block}>
          <View style={styles.blockHeader}>
            <Text style={styles.blockTitle}>예약 체크</Text>
            <Text style={styles.blockSub}>확정 {bookedCount} / {activeTrip.prepItems.length}</Text>
          </View>

          <View style={styles.feedList}>
            {activeTrip.prepItems.map((item) => {
              const st = STATUS_META[item.status];
              return (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    setSelectedItem(item);
                    setSheet('editItem');
                  }}
                  style={styles.feedCard}
                >
                  <Image
                    source={{ uri: getCategoryPhoto(item.category) }}
                    style={styles.feedThumb}
                  />
                  <View style={{ flex: 1, gap: 3 }}>
                    <View style={styles.feedHeader}>
                      <Text style={styles.feedCat}>{PREP_CATEGORY_LABELS[item.category]}</Text>
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          updatePrepItem(item.id, { status: st.next });
                        }}
                        style={[styles.statusBadge, { backgroundColor: st.bg }]}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel={`${item.title} 예약 상태 변경, 현재 ${st.label}`}
                      >
                        <Text style={[styles.statusBadgeText, { color: st.color }]}>{st.label}</Text>
                      </Pressable>
                    </View>
                    <Text style={styles.feedTitle} numberOfLines={2}>
                      {item.title}
                    </Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                      <Text style={styles.feedPrice}>
                        {formatKRW(item.actualKRW ?? item.estimatedKRW)}
                      </Text>
                      {item.dealPriceKRW && item.status !== 'booked' ? (
                        <Text style={styles.feedDeal}>특가 {formatKRW(item.dealPriceKRW)}</Text>
                      ) : null}
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* "다음 여행지" Visual Photo Carousel */}
        <View style={styles.block}>
          <View style={styles.blockHeader}>
            <Text style={styles.blockTitle}>다음 여행지</Text>
            <Pressable onPress={() => setSheet('discover')} hitSlop={8}>
              <Text style={styles.linkText}>AI 맞춤 추천 ›</Text>
            </Pressable>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.carouselPad}
          >
            {QUICK_DISCOVER_SPOTS.map((spot: QuickDiscoverSpot) => (
              <Pressable
                key={spot.destination}
                onPress={() => startSpotTrip(spot)}
                style={styles.spotCard}
              >
                <ImageBackground
                  source={{ uri: spot.photo }}
                  style={styles.spotPhoto}
                  imageStyle={{ borderRadius: 18 }}
                >
                  <PhotoShade />
                  <View style={styles.spotScrim}>
                    <View style={styles.spotTagPill}>
                      <Text style={styles.spotTagText}>{spot.tag}</Text>
                    </View>
                    <View>
                      <Text style={styles.spotCity}>{spot.destination}</Text>
                      <Text style={styles.spotBlurb} numberOfLines={1}>
                        {spot.blurb}
                      </Text>
                      <Text style={styles.spotPrice}>약 {formatKRW(spot.budgetKRW)}</Text>
                    </View>
                  </View>
                </ImageBackground>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </ScrollView>

      {/* Bottom Sheet: AI Deal Briefing & Area Guide */}
      <Modal
        visible={sheet === 'briefing'}
        transparent
        animationType="slide"
        onRequestClose={() => setSheet(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{activeTrip.destination} 특가 · 동네 가이드</Text>
              <Pressable onPress={() => setSheet(null)} hitSlop={8}>
                <Icon name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 520 }}>
              <Button
                title={briefing ? 'AI 다시 분석하기' : 'AI 특가 · 동네 분석받기'}
                loading={loadingAI}
                onPress={handleRunBriefing}
              />
              {aiError ? <Text style={styles.errText}>{aiError}</Text> : null}

              {briefing ? (
                <View style={{ gap: 14, marginTop: 14 }}>
                  <Text style={styles.bodyText}>{briefing.summary}</Text>

                  <View style={styles.priceSummaryBox}>
                    <Text style={styles.priceLine}>✈️ 항공 · {briefing.flightRange}</Text>
                    <Text style={styles.priceLine}>🏨 숙소 · {briefing.stayRange}</Text>
                    <Text style={styles.priceLine}>🍽️ 식비 · {briefing.dailyFoodBudget}</Text>
                  </View>

                  {briefing.recommendedAreas && briefing.recommendedAreas.length > 0 ? (
                    <View style={{ gap: 8 }}>
                      <Text style={styles.sheetSubTitle}>어느 동네에 묵을까?</Text>
                      {briefing.recommendedAreas.map((area) => (
                        <View key={area.name} style={styles.areaCard}>
                          <View style={{ flex: 1, gap: 2 }}>
                            <Text style={styles.areaName}>
                              {area.name} · <Text style={{ color: colors.primary }}>{area.avgNightKRW}</Text>
                            </Text>
                            <Text style={styles.areaMeta}>{area.pros}</Text>
                          </View>
                          <Pressable onPress={() => openPlaceOnMap(area.name)} hitSlop={6}>
                            <Icon name="mapPin" size={16} color={colors.primary} />
                          </Pressable>
                        </View>
                      ))}
                    </View>
                  ) : null}

                  <View style={{ gap: 5 }}>
                    <Text style={styles.sheetSubTitle}>특가 · 절약 팁</Text>
                    {[...briefing.bestTimingTips, ...briefing.moneySavingTips]
                      .slice(0, 4)
                      .map((tip, i) => (
                        <Text key={i} style={styles.areaMeta}>
                          · {tip}
                        </Text>
                      ))}
                  </View>
                </View>
              ) : null}

              <Text style={[styles.sheetSubTitle, { marginTop: 16, marginBottom: 8 }]}>
                실시간 최저가 바로 검색
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 12 }}>
                {searchLinks.map((lnk) => (
                  <Pressable
                    key={lnk.label}
                    onPress={() => Linking.openURL(lnk.url)}
                    style={styles.searchPill}
                  >
                    <Text style={styles.searchPillText}>{lnk.label}</Text>
                    <Icon name="externalLink" size={12} color={colors.textMuted} />
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Bottom Sheet: Flight Deal Alert */}
      <Modal
        visible={sheet === 'alert'}
        transparent
        animationType="slide"
        onRequestClose={() => setSheet(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>특가 체크 알림</Text>
              <Pressable onPress={() => setSheet(null)} hitSlop={8}>
                <Icon name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            <View style={{ gap: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View>
                  <Text style={styles.sheetSubTitle}>알림 켜기</Text>
                  <Text style={styles.areaMeta}>항공권 특가가 잘 뜨는 시간에 알려드려요</Text>
                </View>
                <Toggle
                  value={dealAlert.enabled}
                  onValueChange={async (enabled) => {
                    const res = await updateDealAlert({ enabled });
                    setAlertNotice(res.message);
                  }}
                />
              </View>

              {dealAlert.enabled ? (
                <>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    {WEEKDAY_LABELS.map((w) => {
                      const active = dealAlert.weekdays.includes(w.day);
                      return (
                        <Pressable
                          key={w.day}
                          onPress={async () => {
                            const has = dealAlert.weekdays.includes(w.day);
                            const next = has
                              ? dealAlert.weekdays.filter((d) => d !== w.day)
                              : [...dealAlert.weekdays, w.day];
                            if (next.length === 0) return;
                            const res = await updateDealAlert({ cadence: 'weekly', weekdays: next });
                            setAlertNotice(res.message);
                          }}
                          style={[styles.dayCircle, active && styles.dayCircleActive]}
                        >
                          <Text style={[styles.dayCircleText, active && { color: colors.white }]}>
                            {w.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {TIME_PRESETS.map((tp) => {
                      const active = dealAlert.hour === tp.hour;
                      return (
                        <Pressable
                          key={tp.label}
                          onPress={async () => {
                            const res = await updateDealAlert({ hour: tp.hour, minute: tp.minute });
                            setAlertNotice(res.message);
                          }}
                          style={[styles.chip, active && styles.chipActive]}
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {tp.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <Button
                    title="테스트 알림 보내기"
                    variant="secondary"
                    size="sm"
                    onPress={async () => {
                      const res = await sendTestDealAlert(activeTrip, activePersona);
                      setAlertNotice(res.message);
                    }}
                  />
                </>
              ) : null}

              {alertNotice ? <Text style={styles.noticeText}>{alertNotice}</Text> : null}
            </View>
          </View>
        </View>
      </Modal>

      {/* Bottom Sheet: AI Destination Recommender */}
      <Modal
        visible={sheet === 'discover'}
        transparent
        animationType="slide"
        onRequestClose={() => setSheet(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>AI 맞춤 여행지 추천</Text>
              <Pressable onPress={() => setSheet(null)} hitSlop={8}>
                <Icon name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 520 }}>
              <View style={{ gap: 12 }}>
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  {DAY_OPTIONS.map((o) => (
                    <Pressable
                      key={o.days}
                      onPress={() => setPickDays(o.days)}
                      style={[styles.chip, pickDays === o.days && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, pickDays === o.days && styles.chipTextActive]}>
                        {o.label}
                      </Text>
                    </Pressable>
                  ))}
                  {BUDGET_OPTIONS.map((o) => (
                    <Pressable
                      key={o.amount}
                      onPress={() => setPickBudget(o.amount)}
                      style={[styles.chip, pickBudget === o.amount && styles.chipActive]}
                    >
                      <Text
                        style={[styles.chipText, pickBudget === o.amount && styles.chipTextActive]}
                      >
                        {o.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  {VIBE_OPTIONS.map((o) => (
                    <Pressable
                      key={o.id}
                      onPress={() => setPickVibe(o.id)}
                      style={[styles.chip, pickVibe === o.id && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, pickVibe === o.id && styles.chipTextActive]}>
                        {o.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Button
                  title="내 스타일로 3곳 추천받기"
                  loading={loadingDest}
                  onPress={handleRecommendDestinations}
                />

                {destResults.map((rec) => (
                  <Pressable
                    key={rec.id}
                    onPress={() =>
                      startSpotTrip({
                        destination: rec.destination,
                        country: rec.country,
                        currency: rec.currency,
                        nights: rec.recommendedNights,
                        budgetKRW: rec.estimatedTotalKRW,
                        flightKRW: rec.flightEstimateKRW,
                        stayKRW: rec.stayEstimateKRW,
                        tag: rec.dealHighlight,
                        blurb: rec.bestFor,
                      })
                    }
                    style={styles.recCard}
                  >
                    <Image
                      source={{ uri: getDestinationPhoto(rec.destination, rec.country) }}
                      style={styles.recThumb}
                    />
                    <View style={{ flex: 1, gap: 3 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <Text style={styles.areaName}>
                          {rec.destination} · {rec.country}
                        </Text>
                        <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>
                          약 {formatKRW(rec.estimatedTotalKRW)}
                        </Text>
                      </View>
                      <Text style={{ color: colors.warning, fontSize: 11, fontWeight: '600' }}>
                        {rec.dealHighlight}
                      </Text>
                      <Text style={styles.areaMeta} numberOfLines={2}>
                        {rec.reason}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Bottom Sheet: Add Prep Item */}
      <Modal
        visible={sheet === 'add'}
        transparent
        animationType="slide"
        onRequestClose={() => setSheet(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>준비 항목 추가</Text>
              <Pressable onPress={() => setSheet(null)} hitSlop={8}>
                <Icon name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            <View style={{ gap: 10 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {PREP_CATS.map((c) => (
                    <Pressable
                      key={c}
                      onPress={() => setCat(c)}
                      style={[styles.chip, cat === c && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, cat === c && styles.chipTextActive]}>
                        {PREP_CATEGORY_LABELS[c]}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </ScrollView>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="항목명 (예: 대한항공 왕복, 시부야 호텔)"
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
                placeholder="특가 메모 (선택)"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
              />
              <Button title="저장하기" onPress={handleAddPrep} />
            </View>
          </View>
        </View>
      </Modal>

      {/* Bottom Sheet: Edit Selected Prep Item */}
      <Modal
        visible={sheet === 'editItem' && Boolean(liveSelectedItem)}
        transparent
        animationType="slide"
        onRequestClose={() => setSheet(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            {liveSelectedItem ? (
              <>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle} numberOfLines={1}>
                    {liveSelectedItem.title}
                  </Text>
                  <Pressable onPress={() => setSheet(null)} hitSlop={8}>
                    <Icon name="close" size={20} color={colors.textSecondary} />
                  </Pressable>
                </View>
                <View style={{ gap: 10 }}>
                  <TextInput
                    value={liveSelectedItem.actualKRW ? String(liveSelectedItem.actualKRW) : ''}
                    onChangeText={(v) => {
                      const n = Number(v.replace(/,/g, ''));
                      updatePrepItem(liveSelectedItem.id, {
                        actualKRW: n > 0 ? Math.round(n) : undefined,
                      });
                    }}
                    placeholder="실제 확정 금액 (원)"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="numeric"
                    style={styles.input}
                  />
                  <TextInput
                    value={liveSelectedItem.memo ?? ''}
                    onChangeText={(memo) => updatePrepItem(liveSelectedItem.id, { memo })}
                    placeholder="예약번호 · 메모"
                    placeholderTextColor={colors.textMuted}
                    style={styles.input}
                  />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Button
                      title="지도에서 보기"
                      variant="secondary"
                      size="sm"
                      onPress={() => openPlaceOnMap(liveSelectedItem.title)}
                      style={{ flex: 1 }}
                    />
                    <Button
                      title="삭제"
                      variant="danger"
                      size="sm"
                      onPress={() => {
                        deletePrepItem(liveSelectedItem.id);
                        setSheet(null);
                      }}
                    />
                  </View>
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { flex: 1 },
  content: { paddingBottom: 32, gap: 22 },
  sectionPad: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: 12 },
  heroCard: {
    minHeight: 196,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
  },
  heroImg: { borderRadius: 22 },
  heroScrim: {
    flex: 1,
    padding: 18,
    justifyContent: 'space-between',
  },
  heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroGlassPill: {
    backgroundColor: 'rgba(0,0,0,0.52)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.full,
  },
  heroPillText: { color: colors.white, fontSize: 11, fontWeight: '700' },
  heroCity: { color: colors.white, fontSize: 28, fontWeight: '800', letterSpacing: -0.6 },
  heroSub: { color: 'rgba(255,255,255,0.88)', fontSize: 13, fontWeight: '600' },
  quickActionBar: { flexDirection: 'row', gap: 8 },
  quickActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.surfaceSheet,
    paddingVertical: 12,
    borderRadius: 14,
  },
  quickActionText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  block: { gap: 12 },
  blockHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
  },
  blockTitle: { color: colors.white, fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  blockSub: { color: colors.textMuted, fontSize: 12 },
  linkText: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  carouselPad: { paddingHorizontal: spacing.lg, gap: 12 },
  spotCard: { width: 158, height: 204, borderRadius: 18, overflow: 'hidden' },
  spotPhoto: { flex: 1, backgroundColor: colors.surfaceElevated },
  spotScrim: {
    flex: 1,
    padding: 12,
    justifyContent: 'space-between',
  },
  spotTagPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  spotTagText: { color: colors.white, fontSize: 10, fontWeight: '700' },
  spotCity: { color: colors.white, fontSize: 18, fontWeight: '800' },
  spotBlurb: { color: 'rgba(255,255,255,0.86)', fontSize: 11, marginTop: 2 },
  spotPrice: { color: '#7DD3FC', fontSize: 12, fontWeight: '800', marginTop: 4 },
  feedList: { paddingHorizontal: spacing.lg, gap: 10 },
  feedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surfaceSheet,
    padding: 10,
    borderRadius: 16,
  },
  feedThumb: {
    width: 60,
    height: 60,
    borderRadius: 12,
    backgroundColor: colors.surfaceElevated,
  },
  feedHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  feedCat: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
  feedTitle: { color: colors.white, fontSize: 14, fontWeight: '700' },
  feedPrice: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
  feedDeal: { color: colors.warning, fontSize: 12, fontWeight: '700' },
  statusBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: radii.full },
  statusBadgeText: { fontSize: 11, fontWeight: '700' },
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
  modalTitle: { color: colors.white, fontSize: 17, fontWeight: '800', flex: 1 },
  sheetSubTitle: { color: colors.white, fontSize: 14, fontWeight: '700' },
  bodyText: { color: colors.text, fontSize: 13, lineHeight: 20 },
  priceSummaryBox: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 14,
    padding: 12,
    gap: 6,
  },
  priceLine: { color: colors.text, fontSize: 13, fontWeight: '600' },
  areaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  areaName: { color: colors.white, fontSize: 13, fontWeight: '700' },
  areaMeta: { color: colors.textSecondary, fontSize: 12, lineHeight: 17 },
  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.full,
  },
  searchPillText: { color: colors.text, fontSize: 12, fontWeight: '600' },
  dayCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircleActive: { backgroundColor: colors.primary },
  dayCircleText: { color: colors.textSecondary, fontSize: 13, fontWeight: '700' },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceElevated,
  },
  chipActive: { backgroundColor: colors.white },
  chipText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: colors.black, fontWeight: '700' },
  noticeText: { color: colors.primary, fontSize: 12, lineHeight: 18 },
  errText: { color: colors.danger, fontSize: 12, marginTop: 8 },
  input: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: colors.text,
    fontSize: 14,
  },
  recCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surfaceElevated,
    borderRadius: 14,
    padding: 10,
  },
  recThumb: { width: 64, height: 64, borderRadius: 12, backgroundColor: colors.surfaceMuted },
});
