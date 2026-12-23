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
import {
  INTEREST_LABELS,
  ITINERARY_CATEGORY_LABELS,
  PACE_LABELS,
} from '../utils/tripDefaults';
import { AppTab, TripSwitcherBar } from '../components/TripSwitcherBar';
import { Button, Card, SectionHeader } from '../components/ui/Primitives';
import { Icon } from '../components/ui/Icons';
import { ExternalAIHandoffBar } from '../components/ExternalAIHandoffBar';

const IT_CATS: ItineraryCategory[] = [
  'spot',
  'food',
  'cafe',
  'transit',
  'stay',
  'shopping',
  'flight',
];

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
    updateDayTheme,
    replaceDayPlan,
    setTripStage,
  } = useApp();

  const [selectedDayNum, setSelectedDayNum] = useState(1);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [showPlanB, setShowPlanB] = useState(false);
  const [loadingPlanB, setLoadingPlanB] = useState(false);
  const [planBPreview, setPlanBPreview] = useState<{
    theme: string;
    items: ItineraryItem[];
    note: string;
  } | null>(null);
  const [showAiPrompt, setShowAiPrompt] = useState(false);
  const [extraRequest, setExtraRequest] = useState('');
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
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

  const unbookedItems = useMemo(
    () => getUnbookedItineraryItems(activeTrip),
    [activeTrip]
  );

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
    } catch (err) {
      Alert.alert('플랜 B 실패', err instanceof Error ? err.message : '대체 코스를 만들지 못했어요.');
    } finally {
      setLoadingPlanB(false);
    }
  };

  const dayEstTotal = useMemo(
    () => (activeDay?.items ?? []).reduce((sum, it) => sum + (it.estimatedKRW ?? 0), 0),
    [activeDay]
  );

  const dayRouteUrl = useMemo(() => {
    if (!activeDay || activeDay.items.length === 0) return null;
    return buildGoogleMapsDayRouteUrl(activeTrip.destination, activeDay.items);
  }, [activeDay, activeTrip.destination]);

  const openPlace = (provider: MapProvider, placeTitle: string, placeLoc?: string) => {
    const q = buildPlaceQuery(activeTrip.destination, placeTitle, placeLoc);
    Linking.openURL(buildMapSearchUrl(provider, q));
  };

  const handleGenerateItinerary = async () => {
    setGenerating(true);
    setGenError(null);
    try {
      const res = await generateItineraryWithAI({
        config: aiConfig,
        state,
        trip: activeTrip,
        persona: activePersona,
        extraRequest: extraRequest.trim() || undefined,
      });
      replaceItinerary(res.itinerary);
      setSelectedDayNum(1);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : '일정 생성에 실패했습니다.');
    } finally {
      setGenerating(false);
    }
  };

  const handleAddItem = () => {
    if (!title.trim() || !activeDay) {
      Alert.alert('일정명 입력', '방문할 장소나 활동을 입력해주세요.');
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
    setShowAddForm(false);
  };

  const styleLine = [
    PACE_LABELS[state.profile.pace],
    ...state.profile.interests.slice(0, 3).map((i) => INTEREST_LABELS[i]),
  ].join(' · ');

  return (
    <View style={styles.root}>
      <TripSwitcherBar currentStage="plan" onNavigateTab={onNavigate} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Unbooked reservations quick strip */}
        {unbookedItems.length > 0 ? (
          <Pressable
            onPress={() => setSelectedDayNum(unbookedItems[0].dayNumber)}
            style={styles.unbookedStrip}
          >
            <Text style={styles.unbookedText}>
              사전 예약 미완료 {unbookedItems.length}건 · Day {unbookedItems[0].dayNumber}{' '}
              {unbookedItems[0].item.title}
            </Text>
            <Icon name="chevronRight" size={14} color={colors.warning} />
          </Pressable>
        ) : null}

        {/* Day Strip */}
        <View style={styles.dayBar}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.dayTabs}>
              {activeTrip.itinerary.map((day) => {
                const active = activeDay?.dayNumber === day.dayNumber;
                return (
                  <Pressable
                    key={day.dayNumber}
                    onPress={() => setSelectedDayNum(day.dayNumber)}
                    style={[styles.dayTab, active && styles.dayTabActive]}
                  >
                    <Text style={[styles.dayTabText, active && styles.dayTabTextActive]}>
                      Day {day.dayNumber}
                    </Text>
                    <Text style={[styles.dayTabSub, active && styles.dayTabSubActive]}>
                      {formatShortDate(day.date)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </View>

        {/* Active Day Timeline */}
        {activeDay ? (
          <Card>
            <View style={styles.dayHeader}>
              <View style={{ flex: 1 }}>
                <TextInput
                  value={activeDay.theme}
                  onChangeText={(txt) => updateDayTheme(activeDay.dayNumber, txt)}
                  placeholder="이 날의 테마"
                  placeholderTextColor={colors.textMuted}
                  style={styles.themeInput}
                />
                <Text style={styles.daySub}>
                  {activeDay.items.length}개 일정 · 예상 {formatKRW(dayEstTotal)}
                </Text>
              </View>
              <View style={styles.dayActions}>
                <Pressable
                  onPress={() => {
                    setShowPlanB((v) => !v);
                    setPlanBPreview(null);
                  }}
                  hitSlop={6}
                >
                  <Text style={styles.mutedLink}>플랜 B</Text>
                </Pressable>
                {dayRouteUrl ? (
                  <Pressable
                    onPress={() => Linking.openURL(dayRouteUrl)}
                    style={styles.routeBtn}
                    hitSlop={6}
                  >
                    <Icon name="mapPin" size={13} color={colors.primary} />
                    <Text style={styles.linkText}>동선 지도</Text>
                  </Pressable>
                ) : null}
                <Pressable onPress={() => setShowAddForm((v) => !v)} hitSlop={6}>
                  <Text style={styles.linkText}>{showAddForm ? '닫기' : '+ 추가'}</Text>
                </Pressable>
              </View>
            </View>

            {showPlanB ? (
              <View style={styles.planBBox}>
                <Text style={styles.planBTitle}>
                  Day {activeDay.dayNumber} 대체 코스 (비 · 피곤할 때)
                </Text>
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  {['비 오는 날 실내 위주', '피곤해서 이동 최소화', '웨이팅 없는 여유 코스'].map(
                    (reason) => (
                      <Pressable
                        key={reason}
                        onPress={() => handleRunPlanB(reason)}
                        style={styles.pill}
                        disabled={loadingPlanB}
                      >
                        <Text style={styles.pillText}>{reason}</Text>
                      </Pressable>
                    )
                  )}
                </View>
                {loadingPlanB ? (
                  <Text style={styles.mutedText}>대체 코스 만드는 중...</Text>
                ) : null}
                {planBPreview ? (
                  <View style={styles.planBPreview}>
                    <Text style={styles.planBNote}>{planBPreview.note}</Text>
                    {planBPreview.items.map((it) => (
                      <Text key={it.id} style={styles.planBItem}>
                        {it.time} · {it.title}
                      </Text>
                    ))}
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                      <Button
                        title={`Day ${activeDay.dayNumber}에 적용`}
                        size="sm"
                        onPress={() => {
                          replaceDayPlan(activeDay.dayNumber, planBPreview.theme, planBPreview.items);
                          setPlanBPreview(null);
                          setShowPlanB(false);
                        }}
                        style={{ flex: 1 }}
                      />
                      <Button
                        title="취소"
                        variant="secondary"
                        size="sm"
                        onPress={() => {
                          setPlanBPreview(null);
                          setShowPlanB(false);
                        }}
                      />
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}

            {showAddForm ? (
              <View style={styles.addForm}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {IT_CATS.map((c) => {
                      const active = category === c;
                      return (
                        <Pressable
                          key={c}
                          onPress={() => setCategory(c)}
                          style={[styles.pill, active && styles.pillActive]}
                        >
                          <Text style={[styles.pillText, active && styles.pillTextActive]}>
                            {ITINERARY_CATEGORY_LABELS[c]}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </ScrollView>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput
                    value={time}
                    onChangeText={setTime}
                    placeholder="14:00"
                    placeholderTextColor={colors.textMuted}
                    style={[styles.input, { width: 82 }]}
                  />
                  <TextInput
                    value={title}
                    onChangeText={setTitle}
                    placeholder="장소 · 활동 *"
                    placeholderTextColor={colors.textMuted}
                    style={[styles.input, { flex: 1 }]}
                  />
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput
                    value={location}
                    onChangeText={setLocation}
                    placeholder="지역 / 주소"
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
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Pressable
                    onPress={() => setBookingNeeded((v) => !v)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                  >
                    <View style={[styles.miniBox, bookingNeeded && styles.miniBoxOn]}>
                      {bookingNeeded ? <Icon name="check" size={11} color={colors.white} /> : null}
                    </View>
                    <Text style={styles.mutedText}>사전 예약 필요</Text>
                  </Pressable>
                  <Button title="추가" size="sm" onPress={handleAddItem} />
                </View>
              </View>
            ) : null}

            {activeDay.items.length === 0 ? (
              <Text style={styles.emptyText}>
                아직 일정이 없어요. 아래에서 내 스타일로 자동 생성하거나 직접 추가해보세요.
              </Text>
            ) : (
              <View>
                {activeDay.items.map((item, idx) => {
                  const isEditing = editingItemId === item.id;
                  return (
                    <View key={item.id} style={idx > 0 ? styles.timelineBorder : undefined}>
                      <View style={styles.timelineRow}>
                        <Text style={styles.timeCol}>{item.time}</Text>

                        <View style={{ flex: 1, gap: 3 }}>
                          <Pressable
                            onPress={() => setEditingItemId(isEditing ? null : item.id)}
                            style={styles.itemTitleRow}
                          >
                            <Text
                              style={[
                                styles.itemTitle,
                                item.completed && {
                                  textDecorationLine: 'line-through',
                                  color: colors.textMuted,
                                },
                              ]}
                            >
                              {item.title}
                            </Text>
                          </Pressable>

                          <View style={styles.itemSubRow}>
                            <Text style={styles.catLabel}>
                              {ITINERARY_CATEGORY_LABELS[item.category]}
                            </Text>
                            {item.estimatedKRW ? (
                              <Text style={styles.costText}>{formatKRW(item.estimatedKRW)}</Text>
                            ) : null}
                            {item.bookingNeeded ? (
                              <Pressable
                                onPress={() =>
                                  updateItineraryItem(activeDay.dayNumber, item.id, {
                                    booked: !item.booked,
                                  })
                                }
                                hitSlop={6}
                              >
                                <Text
                                  style={[
                                    styles.bookText,
                                    { color: item.booked ? colors.success : colors.warning },
                                  ]}
                                >
                                  {item.booked ? '예약완료' : '예약필요'}
                                </Text>
                              </Pressable>
                            ) : null}
                          </View>

                          {item.notes ? <Text style={styles.itemNote}>{item.notes}</Text> : null}

                          {/* Tappable Map Link */}
                          <View style={styles.mapRow}>
                            <Pressable
                              onPress={() =>
                                openPlace(domestic ? 'naver' : 'google', item.title, item.location)
                              }
                              style={styles.mapLink}
                              hitSlop={6}
                            >
                              <Icon name="mapPin" size={12} color={colors.primary} />
                              <Text style={styles.mapLinkText} numberOfLines={1}>
                                {item.location || item.title} · {domestic ? '네이버지도' : '구글맵'}
                              </Text>
                            </Pressable>
                            {domestic ? (
                              <Pressable
                                onPress={() => openPlace('kakao', item.title, item.location)}
                                hitSlop={6}
                              >
                                <Text style={styles.altMapText}>카카오</Text>
                              </Pressable>
                            ) : null}
                          </View>
                        </View>

                        <View style={styles.rowRight}>
                          <Pressable
                            onPress={() =>
                              updateItineraryItem(activeDay.dayNumber, item.id, {
                                completed: !item.completed,
                              })
                            }
                            style={[styles.checkCircle, item.completed && styles.checkCircleOn]}
                            hitSlop={6}
                          >
                            {item.completed ? (
                              <Icon name="check" size={12} color={colors.white} />
                            ) : null}
                          </Pressable>
                          <Pressable
                            onPress={() => deleteItineraryItem(activeDay.dayNumber, item.id)}
                            hitSlop={8}
                          >
                            <Icon name="trash" size={14} color={colors.textMuted} />
                          </Pressable>
                        </View>
                      </View>

                      {isEditing ? (
                        <View style={styles.inlineEdit}>
                          <View style={{ flexDirection: 'row', gap: 8 }}>
                            <TextInput
                              value={item.time}
                              onChangeText={(t) =>
                                updateItineraryItem(activeDay.dayNumber, item.id, { time: t })
                              }
                              placeholder="10:00"
                              placeholderTextColor={colors.textMuted}
                              style={[styles.input, { width: 78 }]}
                            />
                            <TextInput
                              value={item.estimatedKRW ? String(item.estimatedKRW) : ''}
                              onChangeText={(v) => {
                                const n = Number(v.replace(/,/g, ''));
                                updateItineraryItem(activeDay.dayNumber, item.id, {
                                  estimatedKRW: n > 0 ? Math.round(n) : undefined,
                                });
                              }}
                              placeholder="예상가 (원)"
                              placeholderTextColor={colors.textMuted}
                              keyboardType="numeric"
                              style={[styles.input, { width: 105 }]}
                            />
                            <TextInput
                              value={item.notes ?? ''}
                              onChangeText={(n) =>
                                updateItineraryItem(activeDay.dayNumber, item.id, { notes: n })
                              }
                              placeholder="메모 · 예약번호"
                              placeholderTextColor={colors.textMuted}
                              style={[styles.input, { flex: 1 }]}
                            />
                          </View>
                          {activeTrip.itinerary.length > 1 ? (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <Text style={styles.mutedText}>날짜 이동:</Text>
                              {activeTrip.itinerary.map((d) => (
                                <Pressable
                                  key={d.dayNumber}
                                  onPress={() => {
                                    moveItineraryItemToDay(
                                      activeDay.dayNumber,
                                      d.dayNumber,
                                      item.id
                                    );
                                    setEditingItemId(null);
                                  }}
                                  style={[
                                    styles.moveChip,
                                    d.dayNumber === activeDay.dayNumber && styles.moveChipActive,
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.moveChipText,
                                      d.dayNumber === activeDay.dayNumber && { color: colors.black },
                                    ]}
                                  >
                                    D{d.dayNumber}
                                  </Text>
                                </Pressable>
                              ))}
                            </View>
                          ) : null}
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            )}
          </Card>
        ) : null}

        {/* Clean AI Auto-Plan Section */}
        <Card style={{ borderBottomWidth: 0 }}>
          <SectionHeader
            title="내 스타일로 일정 자동 생성"
            subtitle={styleLine}
            right={
              <Pressable onPress={() => onNavigate('settings')} hitSlop={6}>
                <Text style={styles.mutedLink}>스타일 변경</Text>
              </Pressable>
            }
          />

          {showAiPrompt ? (
            <TextInput
              value={extraRequest}
              onChangeText={setExtraRequest}
              placeholder="예: 오전엔 천천히 시작, 카페 매일 1곳"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { marginBottom: 8 }]}
            />
          ) : null}

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button
              title="AI 일정 생성"
              onPress={handleGenerateItinerary}
              loading={generating}
              style={{ flex: 1 }}
            />
            <Button
              title={showAiPrompt ? '접기' : '요청 추가'}
              variant="secondary"
              onPress={() => setShowAiPrompt((v) => !v)}
            />
          </View>
          {genError ? <Text style={styles.errorText}>{genError}</Text> : null}

          <ExternalAIHandoffBar
            taskTitle={`${activeTrip.destination} 스타일 맞춤 일정`}
            taskInstruction={`내 여행 스타일에 맞춰 ${activeTrip.destination} (${activeTrip.startDate}~${activeTrip.endDate}) 일자별 일정을 동선 효율적으로 짜줘.`}
          />

          <Button
            title="다음 단계 · 3. 여행 중 (비용 · 준비물)"
            variant="secondary"
            onPress={() => {
              setTripStage('live');
              onNavigate('live');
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
  dayBar: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceBorder,
    paddingVertical: 10,
    paddingHorizontal: spacing.lg,
  },
  dayTabs: { flexDirection: 'row', gap: 8 },
  dayTab: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceSheet,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dayTabActive: { backgroundColor: colors.white, borderColor: colors.white },
  dayTabText: { color: colors.text, fontSize: 12, fontWeight: '700' },
  dayTabTextActive: { color: colors.black },
  dayTabSub: { color: colors.textMuted, fontSize: 11 },
  dayTabSubActive: { color: colors.surfaceMuted },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  themeInput: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '700',
    paddingVertical: 0,
  },
  daySub: { color: colors.textMuted, fontSize: 12, marginTop: 3 },
  dayActions: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 2 },
  routeBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  linkText: { color: colors.primary, fontSize: 13, fontWeight: '600' },
  mutedLink: { color: colors.textSecondary, fontSize: 12, fontWeight: '500' },
  mutedText: { color: colors.textSecondary, fontSize: 12 },
  addForm: {
    gap: 8,
    marginBottom: 14,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceBorder,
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
  input: {
    backgroundColor: colors.surfaceSheet,
    borderRadius: radii.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: colors.text,
    fontSize: 13,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
  },
  miniBox: {
    width: 16,
    height: 16,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniBoxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  emptyText: {
    color: colors.textMuted,
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 24,
    lineHeight: 20,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 12,
    gap: 12,
  },
  timelineBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.surfaceBorder,
  },
  timeCol: {
    width: 44,
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  itemTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  itemTitle: { color: colors.text, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  itemSubRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  catLabel: { color: colors.textMuted, fontSize: 11 },
  costText: { color: colors.textSecondary, fontSize: 11, fontWeight: '600' },
  bookText: { fontSize: 11, fontWeight: '700' },
  mapRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 2 },
  mapLink: { flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 1 },
  mapLinkText: { color: colors.primary, fontSize: 12, fontWeight: '500' },
  altMapText: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 2 },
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
  errorText: { color: colors.danger, fontSize: 12, marginTop: 8 },
  unbookedStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
    backgroundColor: colors.warningSoft,
  },
  unbookedText: { color: colors.warning, fontSize: 12, fontWeight: '600', flex: 1 },
  planBBox: {
    gap: 8,
    marginBottom: 14,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceBorder,
  },
  planBTitle: { color: colors.text, fontSize: 13, fontWeight: '700' },
  planBPreview: { gap: 4, marginTop: 4 },
  planBNote: { color: colors.primary, fontSize: 12, marginBottom: 2 },
  planBItem: { color: colors.textSecondary, fontSize: 12 },
  itemNote: { color: colors.textMuted, fontSize: 11 },
  inlineEdit: { paddingLeft: 56, paddingBottom: 12, gap: 8 },
  moveChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceSheet,
  },
  moveChipActive: { backgroundColor: colors.white },
  moveChipText: { color: colors.textSecondary, fontSize: 11, fontWeight: '700' },
});
