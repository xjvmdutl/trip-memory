import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';
import { useApp } from '../store/AppContext';
import { TripStage } from '../types';
import { CURRENCY_PRESETS, formatKRW, getCurrencyPreset } from '../utils/currency';
import { addDays, formatDateKey, getDDayLabel, getTripNightsAndDays } from '../utils/date';
import { Button } from './ui/Primitives';
import { Icon } from './ui/Icons';

export type AppTab = 'prep' | 'plan' | 'live' | 'done' | 'chat' | 'settings';

const STAGE_STEPS: Array<{ id: TripStage; num: string; label: string }> = [
  { id: 'prep', num: '1', label: '준비' },
  { id: 'plan', num: '2', label: '계획' },
  { id: 'live', num: '3', label: '여행' },
  { id: 'done', num: '4', label: '완료' },
];

interface TripSwitcherBarProps {
  currentStage: TripStage;
  onNavigateTab: (tab: AppTab) => void;
}

export const TripSwitcherBar: React.FC<TripSwitcherBarProps> = ({
  currentStage,
  onNavigateTab,
}) => {
  const {
    state,
    activeTrip,
    aiConfig,
    isRefreshingRates,
    selectTrip,
    createTrip,
    updateTrip,
    deleteTrip,
    setTripStage,
    refreshExchangeRates,
  } = useApp();

  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState<'list' | 'create' | 'edit'>('list');

  // Form states for create/edit
  const [title, setTitle] = useState('');
  const [destination, setDestination] = useState('');
  const [country, setCountry] = useState('');
  const [startDate, setStartDate] = useState(addDays(formatDateKey(), 14));
  const [endDate, setEndDate] = useState(addDays(formatDateKey(), 17));
  const [currency, setCurrency] = useState('JPY');
  const [rate, setRate] = useState('9.3');
  const [budget, setBudget] = useState('1500000');
  const [companionsText, setCompanionsText] = useState('나');
  const [styleNote, setStyleNote] = useState('');

  const dday = getDDayLabel(activeTrip.startDate, activeTrip.endDate);
  const dur = getTripNightsAndDays(activeTrip.startDate, activeTrip.endDate);

  const openCreateForm = () => {
    setMode('create');
    setTitle('');
    setDestination('');
    setCountry('');
    setStartDate(addDays(formatDateKey(), 14));
    setEndDate(addDays(formatDateKey(), 17));
    setCurrency('JPY');
    setRate('9.3');
    setBudget('1500000');
    setCompanionsText('나, 친구');
    setStyleNote('');
  };

  const openEditForm = () => {
    setMode('edit');
    setTitle(activeTrip.title);
    setDestination(activeTrip.destination);
    setCountry(activeTrip.country);
    setStartDate(activeTrip.startDate);
    setEndDate(activeTrip.endDate);
    setCurrency(activeTrip.currency);
    setRate(String(activeTrip.exchangeRateToKRW));
    setBudget(String(activeTrip.totalBudgetKRW));
    setCompanionsText(activeTrip.companions.join(', '));
    setStyleNote(activeTrip.styleNote ?? '');
  };

  const handleSelectCurrency = (code: string) => {
    const preset = getCurrencyPreset(code);
    const liveRate = state.exchangeRateCache?.ratesToKRW?.[preset.code];
    setCurrency(preset.code);
    setRate(String(liveRate ?? preset.defaultRateToKRW));
  };

  const handleSaveTrip = () => {
    if (!destination.trim()) {
      Alert.alert('여행지 입력', '여행지(도시 또는 지역)를 입력해주세요.');
      return;
    }
    const companions = companionsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const parsedRate = Number(rate);
    const parsedBudget = Number(budget.replace(/,/g, ''));

    if (mode === 'create') {
      createTrip({
        title: title.trim() || `${destination.trim()} 여행`,
        destination: destination.trim(),
        country: country.trim() || (currency === 'KRW' ? '한국' : '해외'),
        startDate: startDate.trim() || formatDateKey(),
        endDate: endDate.trim() || startDate.trim() || formatDateKey(),
        currency,
        exchangeRateToKRW: parsedRate > 0 ? parsedRate : undefined,
        totalBudgetKRW: parsedBudget > 0 ? parsedBudget : 1000000,
        companions: companions.length > 0 ? companions : ['나'],
        styleNote: styleNote.trim(),
      });
    } else if (mode === 'edit') {
      updateTrip(activeTrip.id, {
        title: title.trim() || `${destination.trim()} 여행`,
        destination: destination.trim(),
        country: country.trim() || activeTrip.country,
        startDate: startDate.trim() || activeTrip.startDate,
        endDate: endDate.trim() || activeTrip.endDate,
        currency,
        exchangeRateToKRW: parsedRate > 0 ? parsedRate : activeTrip.exchangeRateToKRW,
        totalBudgetKRW: parsedBudget >= 0 ? parsedBudget : activeTrip.totalBudgetKRW,
        companions: companions.length > 0 ? companions : ['나'],
        styleNote: styleNote.trim(),
      });
    }
    setMode('list');
    setModalOpen(false);
  };

  const handleDeleteTrip = (tripId: string, tripTitle: string) => {
    if (Platform.OS === 'web') {
      deleteTrip(tripId);
      return;
    }
    Alert.alert('여행 삭제', `"${tripTitle}" 기록을 삭제할까요?`, [
      { text: '취소', style: 'cancel' },
      { text: '삭제', style: 'destructive', onPress: () => deleteTrip(tripId) },
    ]);
  };

  return (
    <>
      <View style={styles.bar}>
        <View style={styles.topRow}>
          <Pressable
            onPress={() => {
              setMode('list');
              setModalOpen(true);
            }}
            style={styles.tripPicker}
          >
            <View style={{ flex: 1 }}>
              <View style={styles.titleLine}>
                <Text style={styles.tripTitle} numberOfLines={1}>
                  {activeTrip.title}
                </Text>
                <Icon name="chevronDown" size={16} color={colors.textSecondary} />
              </View>
              <Text style={styles.tripMeta} numberOfLines={1}>
                {activeTrip.destination} · {dur.label} · {activeTrip.companions.length}명 · 예산{' '}
                {formatKRW(activeTrip.totalBudgetKRW)}
              </Text>
            </View>
          </Pressable>

          <View style={styles.rightCluster}>
            <View style={styles.ddayBadge}>
              <Text style={styles.ddayText}>{dday}</Text>
            </View>
            {aiConfig.demoMode ? (
              <Pressable onPress={() => onNavigateTab('settings')} style={styles.demoChip}>
                <Text style={styles.demoChipText}>체험</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        {/* 4-stage flow bar */}
        <View style={styles.stageRow}>
          {STAGE_STEPS.map((st) => {
            const active = currentStage === st.id;
            const isCurrentTripStage = activeTrip.stage === st.id;
            return (
              <Pressable
                key={st.id}
                onPress={() => {
                  setTripStage(st.id);
                  onNavigateTab(st.id);
                }}
                style={[styles.stagePill, active && styles.stagePillActive]}
              >
                <Text style={[styles.stageText, active && styles.stageTextActive]}>
                  {st.num}. {st.label}
                </Text>
                {isCurrentTripStage && !active ? <View style={styles.stageDot} /> : null}
              </Pressable>
            );
          })}
        </View>
      </View>

      <Modal
        visible={modalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {mode === 'list'
                  ? '내 여행 목록'
                  : mode === 'create'
                    ? '새 여행 만들기'
                    : '현재 여행 수정'}
              </Text>
              <Pressable onPress={() => setModalOpen(false)} hitSlop={8}>
                <Icon name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 520 }}>
              {mode === 'list' ? (
                <View style={{ gap: 10 }}>
                  {state.trips.map((t) => {
                    const selected = t.id === activeTrip.id;
                    const tDur = getTripNightsAndDays(t.startDate, t.endDate);
                    return (
                      <Pressable
                        key={t.id}
                        onPress={() => {
                          selectTrip(t.id);
                          setModalOpen(false);
                        }}
                        style={[styles.tripRow, selected && styles.tripRowActive]}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={styles.tripRowTitle}>{t.title}</Text>
                          <Text style={styles.tripRowSub}>
                            {t.destination} ({t.country}) · {t.startDate} ~ {t.endDate} ({tDur.label})
                          </Text>
                        </View>
                        {selected ? (
                          <Icon name="check" size={18} color={colors.primary} />
                        ) : state.trips.length > 1 ? (
                          <Pressable
                            onPress={() => handleDeleteTrip(t.id, t.title)}
                            hitSlop={8}
                          >
                            <Icon name="trash" size={16} color={colors.danger} />
                          </Pressable>
                        ) : null}
                      </Pressable>
                    );
                  })}

                  <View style={styles.modalBtnRow}>
                    <Button
                      title="현재 여행 수정"
                      variant="secondary"
                      size="sm"
                      onPress={openEditForm}
                      style={{ flex: 1 }}
                    />
                    <Button
                      title="+ 새 여행 만들기"
                      size="sm"
                      onPress={openCreateForm}
                      style={{ flex: 1 }}
                    />
                  </View>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  <View>
                    <Text style={styles.label}>여행 이름</Text>
                    <TextInput
                      value={title}
                      onChangeText={setTitle}
                      placeholder="예: 오사카 3박 4일 먹방 여행"
                      placeholderTextColor={colors.textMuted}
                      style={styles.input}
                    />
                  </View>

                  <View style={styles.twoCol}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>여행지 (도시/지역) *</Text>
                      <TextInput
                        value={destination}
                        onChangeText={setDestination}
                        placeholder="예: 오사카, 제주, 파리"
                        placeholderTextColor={colors.textMuted}
                        style={styles.input}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>국가</Text>
                      <TextInput
                        value={country}
                        onChangeText={setCountry}
                        placeholder="예: 일본, 한국"
                        placeholderTextColor={colors.textMuted}
                        style={styles.input}
                      />
                    </View>
                  </View>

                  <View style={styles.twoCol}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>출발일 (YYYY-MM-DD)</Text>
                      <TextInput
                        value={startDate}
                        onChangeText={setStartDate}
                        placeholder="2026-12-30"
                        placeholderTextColor={colors.textMuted}
                        style={styles.input}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>도착일 (YYYY-MM-DD)</Text>
                      <TextInput
                        value={endDate}
                        onChangeText={setEndDate}
                        placeholder="2027-01-02"
                        placeholderTextColor={colors.textMuted}
                        style={styles.input}
                      />
                    </View>
                  </View>

                  <View>
                    <Text style={styles.label}>현지 통화</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        {CURRENCY_PRESETS.map((c) => {
                          const active = currency === c.code;
                          return (
                            <Pressable
                              key={c.code}
                              onPress={() => handleSelectCurrency(c.code)}
                              style={[styles.chip, active && styles.chipActive]}
                            >
                              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                                {c.code} ({c.symbol})
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </ScrollView>
                  </View>

                  <View style={styles.twoCol}>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={styles.label}>환율 (1 {currency} = ?원)</Text>
                        {currency !== 'KRW' ? (
                          <Pressable
                            onPress={async () => {
                              await refreshExchangeRates(true);
                              const live = state.exchangeRateCache?.ratesToKRW?.[currency];
                              if (live) setRate(String(live));
                            }}
                            hitSlop={6}
                          >
                            <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '600' }}>
                              {isRefreshingRates ? '갱신 중...' : '실시간'}
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                      <TextInput
                        value={rate}
                        onChangeText={setRate}
                        keyboardType="decimal-pad"
                        style={styles.input}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>총 예산 (원)</Text>
                      <TextInput
                        value={budget}
                        onChangeText={setBudget}
                        keyboardType="numeric"
                        style={styles.input}
                      />
                    </View>
                  </View>

                  <View>
                    <Text style={styles.label}>동행자 (쉼표로 구분 · 정산에 사용)</Text>
                    <TextInput
                      value={companionsText}
                      onChangeText={setCompanionsText}
                      placeholder="예: 나, 민지, 철수"
                      placeholderTextColor={colors.textMuted}
                      style={styles.input}
                    />
                  </View>

                  <View>
                    <Text style={styles.label}>이번 여행 스타일 메모</Text>
                    <TextInput
                      value={styleNote}
                      onChangeText={setStyleNote}
                      placeholder="예: 카페 투어 + 야경 위주, 너무 많이 걷지 않게"
                      placeholderTextColor={colors.textMuted}
                      style={styles.input}
                    />
                  </View>

                  <View style={styles.modalBtnRow}>
                    <Button
                      title="목록으로"
                      variant="secondary"
                      size="sm"
                      onPress={() => setMode('list')}
                      style={{ flex: 1 }}
                    />
                    <Button
                      title={mode === 'create' ? '여행 생성' : '수정 저장'}
                      size="sm"
                      onPress={handleSaveTrip}
                      style={{ flex: 1 }}
                    />
                  </View>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.bg,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceBorder,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  tripPicker: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tripTitle: {
    color: colors.white,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
    flexShrink: 1,
  },
  tripMeta: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  rightCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ddayBadge: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  ddayText: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '700',
  },
  demoChip: {
    backgroundColor: colors.warningSoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  demoChipText: {
    color: colors.warning,
    fontSize: 11,
    fontWeight: '700',
  },
  stageRow: {
    flexDirection: 'row',
    gap: 4,
    backgroundColor: colors.surfaceSheet,
    padding: 3,
    borderRadius: radii.md,
  },
  stagePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 6,
    borderRadius: radii.sm,
    backgroundColor: 'transparent',
  },
  stagePillActive: {
    backgroundColor: colors.surfaceMuted,
  },
  stageText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  stageTextActive: {
    color: colors.white,
    fontWeight: '700',
  },
  stageDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.surfaceSheet,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  modalTitle: {
    color: colors.white,
    fontSize: 17,
    fontWeight: '700',
  },
  tripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
    gap: 10,
  },
  tripRowActive: {
    borderColor: colors.primary,
  },
  tripRowTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  tripRowSub: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
    marginBottom: 8,
  },
  label: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  input: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: colors.text,
    fontSize: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceElevated,
  },
  chipActive: {
    backgroundColor: colors.primary,
  },
  chipText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextActive: {
    color: colors.white,
  },
});
