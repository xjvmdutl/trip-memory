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
import { ItineraryCategory, ItineraryItem } from '../types';
import {
  generateItineraryWithAI,
  generatePlanBForDayWithAI,
} from '../services/ai/client';
import { formatKRW } from '../utils/currency';
import { formatShortDate } from '../utils/date';
import {
  buildGoogleMapsDayRouteUrl,
  buildMapSearchUrl,
  buildPlaceQuery,
  isDomesticTrip,
  MapProvider,
} from '../utils/mapLinks';
import { getUnbookedItineraryItems } from '../utils/tripAnalytics';
import { ITINERARY_CATEGORY_LABELS } from '../utils/tripDefaults';
import { getCategoryPhoto, getDestinationPhoto } from '../utils/travelPhotos';
import { AppTab, TripSwitcherBar } from '../components/TripSwitcherBar';
import { Button } from '../components/ui/Primitives';
import { Icon } from '../components/ui/Icons';

const IT_CATS: ItineraryCategory[] = [
  'spot',
  'food',
  'cafe',
  'transit',
  'stay',
  'shopping',
  'flight',
];

type PlanSheet = null | 'add' | 'planB' | 'editItem';

export const PlanScreen: React.FC<{ onNavigate: (tab: AppTab) => void }> = ({ onNavigate }) => {
  const {
    state,
    aiConfig,
    activePersona,
    activeTrip,
    replaceItinerary,
    addItineraryItem,
    updateItineraryItem,
    moveItineraryItemToDay,
    deleteItineraryItem,
    replaceDayPlan,
  } = useApp();

  const [selectedDayNum, setSelectedDayNum] = useState(1);
  const [sheet, setSheet] = useState<PlanSheet>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);

  const [generating, setGenerating] = useState(false);
  const [loadingPlanB, setLoadingPlanB] = useState(false);
  const [planBPreview, setPlanBPreview] = useState<{
    theme: string;
    items: ItineraryItem[];
    note: string;
  } | null>(null);

  // Add item form
  const [time, setTime] = useState('14:00');
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState<ItineraryCategory>('spot');
  const [estKRW, setEstKRW] = useState('');
  const [bookingNeeded, setBookingNeeded] = useState(false);

  const activeDay = useMemo(
    () =>
      activeTrip.itinerary.find((d) => d.dayNumber === selectedDayNum) ??
      activeTrip.itinerary[0],
    [activeTrip.itinerary, selectedDayNum]
  );

  const domestic = useMemo(
    () => isDomesticTrip(activeTrip.country, activeTrip.currency),
    [activeTrip.country, activeTrip.currency]
  );

  const unbooked = useMemo(() => getUnbookedItineraryItems(activeTrip), [activeTrip]);

  const dayRouteUrl = useMemo(() => {
    if (!activeDay || activeDay.items.length === 0) return null;
    return buildGoogleMapsDayRouteUrl(activeTrip.destination, activeDay.items);
  }, [activeDay, activeTrip.destination]);

  const heroPhoto = useMemo(
    () => getDestinationPhoto(activeTrip.destination, activeTrip.country),
    [activeTrip.destination, activeTrip.country]
  );

  const openPlace = (provider: MapProvider, placeTitle: string, placeLoc?: string) => {
    const q = buildPlaceQuery(activeTrip.destination, placeTitle, placeLoc);
    Linking.openURL(buildMapSearchUrl(provider, q));
  };

  const handleGenerateItinerary = async () => {
    setGenerating(true);
    try {
      const res = await generateItineraryWithAI({
        config: aiConfig,
        state,
        trip: activeTrip,
        persona: activePersona,
      });
      replaceItinerary(res.itinerary);
      setSelectedDayNum(1);
    } catch (err) {
      Alert.alert('일정 생성 실패', err instanceof Error ? err.message : '다시 시도해주세요.');
    } finally {
      setGenerating(false);
    }
  };

  const handleRunPlanB = async (reason: string) => {
    if (!activeDay) return;
    setLoadingPlanB(true);
    try {
      const res = await generatePlanBForDayWithAI({
        config: aiConfig,
        state,
        trip: activeTrip,
        day: activeDay,
        persona: activePersona,
        reason,
      });
      setPlanBPreview({ theme: res.theme, items: res.items, note: res.note });
    } finally {
      setLoadingPlanB(false);
    }
  };

  const handleAddItem = () => {
    if (!title.trim() || !activeDay) {
      Alert.alert('입력 필요', '장소나 일정을 입력해주세요.');
      return;
    }
    const cost = Number(estKRW.replace(/,/g, '')) || 0;
    addItineraryItem(activeDay.dayNumber, {
      time: time.trim() || '12:00',
      title: title.trim(),
      location: location.trim() || undefined,
      category,
      estimatedKRW: cost > 0 ? cost : undefined,
      bookingNeeded,
      booked: false,
      completed: false,
    });
    setTitle('');
    setLocation('');
    setEstKRW('');
    setBookingNeeded(false);
    setSheet(null);
  };

  const editingItem =
    activeDay && editingItemId
      ? activeDay.items.find((it) => it.id === editingItemId) ?? null
      : null;

  return (
    <View style={styles.root}>
      <TripSwitcherBar currentStage="plan" onNavigateTab={onNavigate} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Visual Day Banner */}
        {activeDay ? (
          <View style={styles.topSection}>
            <ImageBackground
              source={{ uri: heroPhoto }}
              style={styles.banner}
              imageStyle={{ borderRadius: 20 }}
            >
              <PhotoShade />
              <View style={styles.bannerScrim}>
                <View style={styles.bannerTop}>
                  <View style={styles.glassPill}>
                    <Text style={styles.glassText}>
                      {activeDay.dayNumber}일차 · {formatShortDate(activeDay.date)}
                    </Text>
                  </View>
                  {dayRouteUrl ? (
                    <Pressable
                      onPress={() => Linking.openURL(dayRouteUrl)}
                      style={styles.mapGlassBtn}
                    >
                      <Icon name="mapPin" size={13} color={colors.white} />
                      <Text style={styles.glassText}>동선 지도</Text>
                    </Pressable>
                  ) : null}
                </View>

                <Text style={styles.bannerTheme} numberOfLines={2}>
                  {activeDay.theme}
                </Text>
              </View>
            </ImageBackground>

            {/* Day Pills */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {activeTrip.itinerary.map((d) => {
                  const active = activeDay.dayNumber === d.dayNumber;
                  return (
                    <Pressable
                      key={d.dayNumber}
                      onPress={() => setSelectedDayNum(d.dayNumber)}
                      style={[styles.dayPill, active && styles.dayPillActive]}
                    >
                      <Text style={[styles.dayPillText, active && styles.dayPillTextActive]}>
                        {d.dayNumber}일차
                      </Text>
                    </Pressable>
                  );
                })}
                {unbooked.length > 0 ? (
                  <Pressable
                    onPress={() => setSelectedDayNum(unbooked[0].dayNumber)}
                    style={styles.warnPill}
                  >
                    <Text style={styles.warnPillText}>예약 {unbooked.length}건</Text>
                  </Pressable>
                ) : null}
              </View>
            </ScrollView>

            {/* 3 Clean Action Buttons */}
            <View style={styles.quickActionBar}>
              <Pressable
                onPress={handleGenerateItinerary}
                disabled={generating}
                style={styles.quickActionBtn}
              >
                <Icon name="sparkles" size={17} color={colors.primary} />
                <Text style={styles.quickActionText}>
                  {generating ? '짜는 중...' : 'AI 일정'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setPlanBPreview(null);
                  setSheet('planB');
                }}
                style={styles.quickActionBtn}
              >
                <Text style={styles.quickActionText}>대안 일정</Text>
              </Pressable>
              <Pressable
                onPress={() => setSheet('add')}
                style={styles.quickActionBtn}
              >
                <Icon name="plus" size={17} color={colors.white} />
                <Text style={styles.quickActionText}>일정 추가</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {/* Visual Itinerary Feed Cards */}
        {activeDay ? (
          <View style={styles.feedList}>
            {activeDay.items.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>아직 일정이 비어 있어요</Text>
                <Text style={styles.emptySub}>위에서 ‘AI 일정’를 눌러 바로 채워보세요</Text>
              </View>
            ) : (
              activeDay.items.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    setEditingItemId(item.id);
                    setSheet('editItem');
                  }}
                  style={[styles.placeCard, item.completed && { opacity: 0.55 }]}
                >
                  <Image
                    source={{ uri: item.category === 'spot' ? heroPhoto : getCategoryPhoto(item.category) }}
                    style={styles.placeThumb}
                  />

                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={styles.placeTime}>{item.time}</Text>
                      <Text style={styles.placeCat}>
                        {ITINERARY_CATEGORY_LABELS[item.category]}
                      </Text>
                      {item.bookingNeeded ? (
                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation();
                            updateItineraryItem(activeDay.dayNumber, item.id, {
                              booked: !item.booked,
                            });
                          }}
                          hitSlop={6}
                        >
                          <Text
                            style={[
                              styles.bookBadge,
                              { color: item.booked ? colors.success : colors.warning },
                            ]}
                          >
                            {item.booked ? '예약완료' : '예약필요'}
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>

                    <Text
                      style={[
                        styles.placeTitle,
                        item.completed && { textDecorationLine: 'line-through' },
                      ]}
                      numberOfLines={2}
                    >
                      {item.title}
                    </Text>

                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          openPlace(domestic ? 'naver' : 'google', item.title, item.location);
                        }}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 1 }}
                        hitSlop={6}
                      >
                        <Icon name="mapPin" size={12} color={colors.primary} />
                        <Text style={styles.mapText} numberOfLines={1}>
                          {item.location || '지도 보기'}
                        </Text>
                      </Pressable>
                      {item.estimatedKRW ? (
                        <Text style={styles.costText} numberOfLines={1}>{formatKRW(item.estimatedKRW)}</Text>
                      ) : null}
                    </View>
                  </View>

                  <Pressable
                    onPress={(e) => {
                      e.stopPropagation();
                      updateItineraryItem(activeDay.dayNumber, item.id, {
                        completed: !item.completed,
                      });
                    }}
                    style={[styles.checkCircle, item.completed && styles.checkCircleOn]}
                    hitSlop={8}
                  >
                    {item.completed ? <Icon name="check" size={14} color={colors.white} /> : null}
                  </Pressable>
                </Pressable>
              ))
            )}
          </View>
        ) : null}
      </ScrollView>

      {/* Bottom Sheet: Plan B */}
      <Modal
        visible={sheet === 'planB'}
        transparent
        animationType="slide"
        onRequestClose={() => setSheet(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>대안 일정 (대체 코스)</Text>
              <Pressable onPress={() => setSheet(null)} hitSlop={8}>
                <Icon name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            <View style={{ gap: 12 }}>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                {['비 오는 날 실내', '피곤해서 여유롭게', '웨이팅 피하기'].map((reason) => (
                  <Pressable
                    key={reason}
                    onPress={() => handleRunPlanB(reason)}
                    style={styles.chip}
                    disabled={loadingPlanB}
                  >
                    <Text style={styles.chipText}>{reason}</Text>
                  </Pressable>
                ))}
              </View>
              {loadingPlanB ? <Text style={styles.emptySub}>대체 코스 만드는 중...</Text> : null}
              {planBPreview && activeDay ? (
                <View style={{ gap: 6 }}>
                  <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '600' }}>
                    {planBPreview.note}
                  </Text>
                  {planBPreview.items.map((it) => (
                    <Text key={it.id} style={styles.planBLine}>
                      {it.time} · {it.title}
                    </Text>
                  ))}
                  <Button
                    title={`Day ${activeDay.dayNumber}에 적용하기`}
                    onPress={() => {
                      replaceDayPlan(activeDay.dayNumber, planBPreview.theme, planBPreview.items);
                      setSheet(null);
                    }}
                    style={{ marginTop: 6 }}
                  />
                </View>
              ) : null}
            </View>
          </View>
        </View>
      </Modal>

      {/* Bottom Sheet: Add Itinerary Item */}
      <Modal
        visible={sheet === 'add'}
        transparent
        animationType="slide"
        onRequestClose={() => setSheet(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>일정 추가</Text>
              <Pressable onPress={() => setSheet(null)} hitSlop={8}>
                <Icon name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            <View style={{ gap: 10 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {IT_CATS.map((c) => (
                    <Pressable
                      key={c}
                      onPress={() => setCategory(c)}
                      style={[styles.chip, category === c && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, category === c && styles.chipTextActive]}>
                        {ITINERARY_CATEGORY_LABELS[c]}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </ScrollView>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  value={time}
                  onChangeText={setTime}
                  placeholder="14:00"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { width: 84 }]}
                />
                <TextInput
                  value={title}
                  onChangeText={setTitle}
                  placeholder="장소 · 활동명 *"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { flex: 1 }]}
                />
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  value={location}
                  onChangeText={setLocation}
                  placeholder="동네 / 주소"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { flex: 1 }]}
                />
                <TextInput
                  value={estKRW}
                  onChangeText={setEstKRW}
                  placeholder="예상가 (원)"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                  style={[styles.input, { width: 112 }]}
                />
              </View>
              <Pressable
                onPress={() => setBookingNeeded((v) => !v)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}
              >
                <View style={[styles.checkCircleSm, bookingNeeded && styles.checkCircleOn]}>
                  {bookingNeeded ? <Icon name="check" size={11} color={colors.white} /> : null}
                </View>
                <Text style={styles.chipText}>사전 예약 필요</Text>
              </Pressable>
              <Button title="추가하기" onPress={handleAddItem} />
            </View>
          </View>
        </View>
      </Modal>

      {/* Bottom Sheet: Edit Item */}
      <Modal
        visible={sheet === 'editItem' && Boolean(editingItem && activeDay)}
        transparent
        animationType="slide"
        onRequestClose={() => setSheet(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            {editingItem && activeDay ? (
              <>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle} numberOfLines={1}>
                    {editingItem.title}
                  </Text>
                  <Pressable onPress={() => setSheet(null)} hitSlop={8}>
                    <Icon name="close" size={20} color={colors.textSecondary} />
                  </Pressable>
                </View>
                <View style={{ gap: 10 }}>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TextInput
                      value={editingItem.time}
                      onChangeText={(t) =>
                        updateItineraryItem(activeDay.dayNumber, editingItem.id, { time: t })
                      }
                      placeholder="10:00"
                      placeholderTextColor={colors.textMuted}
                      style={[styles.input, { width: 84 }]}
                    />
                    <TextInput
                      value={editingItem.estimatedKRW ? String(editingItem.estimatedKRW) : ''}
                      onChangeText={(v) => {
                        const n = Number(v.replace(/,/g, ''));
                        updateItineraryItem(activeDay.dayNumber, editingItem.id, {
                          estimatedKRW: n > 0 ? Math.round(n) : undefined,
                        });
                      }}
                      placeholder="예상 비용 (원)"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="numeric"
                      style={[styles.input, { flex: 1 }]}
                    />
                  </View>
                  <TextInput
                    value={editingItem.notes ?? ''}
                    onChangeText={(notes) =>
                      updateItineraryItem(activeDay.dayNumber, editingItem.id, { notes })
                    }
                    placeholder="메모 · 예약번호"
                    placeholderTextColor={colors.textMuted}
                    style={styles.input}
                  />
                  {activeTrip.itinerary.length > 1 ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={styles.emptySub}>날짜 이동:</Text>
                      {activeTrip.itinerary.map((d) => (
                        <Pressable
                          key={d.dayNumber}
                          onPress={() => {
                            moveItineraryItemToDay(activeDay.dayNumber, d.dayNumber, editingItem.id);
                            setSheet(null);
                          }}
                          style={[
                            styles.chip,
                            d.dayNumber === activeDay.dayNumber && styles.chipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              d.dayNumber === activeDay.dayNumber && styles.chipTextActive,
                            ]}
                          >
                            D{d.dayNumber}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Button
                      title={domestic ? '네이버지도' : '구글맵 열기'}
                      variant="secondary"
                      size="sm"
                      onPress={() =>
                        openPlace(
                          domestic ? 'naver' : 'google',
                          editingItem.title,
                          editingItem.location
                        )
                      }
                      style={{ flex: 1 }}
                    />
                    {domestic ? (
                      <Button
                        title="카카오맵"
                        variant="secondary"
                        size="sm"
                        onPress={() =>
                          openPlace('kakao', editingItem.title, editingItem.location)
                        }
                      />
                    ) : null}
                    <Button
                      title="삭제"
                      variant="danger"
                      size="sm"
                      onPress={() => {
                        deleteItineraryItem(activeDay.dayNumber, editingItem.id);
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
  content: { paddingBottom: 32, gap: 16 },
  topSection: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: 12 },
  banner: {
    minHeight: 146,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
  },
  bannerScrim: {
    flex: 1,
    padding: 16,
    justifyContent: 'space-between',
  },
  bannerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  glassPill: {
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.full,
  },
  mapGlassBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0,149,246,0.85)',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: radii.full,
  },
  glassText: { color: colors.white, fontSize: 11, fontWeight: '700' },
  bannerTheme: { color: colors.white, fontSize: 20, fontWeight: '800', letterSpacing: -0.4 },
  dayPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceSheet,
  },
  dayPillActive: { backgroundColor: colors.white },
  dayPillText: { color: colors.textSecondary, fontSize: 13, fontWeight: '700' },
  dayPillTextActive: { color: colors.black },
  warnPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.full,
    backgroundColor: colors.warningSoft,
  },
  warnPillText: { color: colors.warning, fontSize: 12, fontWeight: '700' },
  quickActionBar: { flexDirection: 'row', gap: 8 },
  quickActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: colors.surfaceSheet,
    paddingVertical: 11,
    borderRadius: 14,
  },
  quickActionText: { color: colors.text, fontSize: 13, fontWeight: '700' },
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
  placeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surfaceSheet,
    padding: 10,
    borderRadius: 18,
  },
  placeThumb: {
    width: 72,
    height: 72,
    borderRadius: 14,
    backgroundColor: colors.surfaceElevated,
  },
  placeTime: { color: colors.white, fontSize: 12, fontWeight: '800' },
  placeCat: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
  bookBadge: { fontSize: 11, fontWeight: '700' },
  placeTitle: { color: colors.white, fontSize: 15, fontWeight: '700' },
  mapText: { flexShrink: 1, color: colors.primary, fontSize: 12, fontWeight: '600' },
  costText: { flexShrink: 0, color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  checkCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.8,
    borderColor: colors.textMuted,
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
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceElevated,
  },
  chipActive: { backgroundColor: colors.white },
  chipText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: colors.black, fontWeight: '700' },
  input: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: colors.text,
    fontSize: 14,
  },
  planBLine: { color: colors.text, fontSize: 13, paddingVertical: 2 },
});
