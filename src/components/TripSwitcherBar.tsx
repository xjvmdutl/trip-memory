import React, { useState } from 'react';
import {
  Alert,
  Image,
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
import { CURRENCY_PRESETS, getCurrencyPreset } from '../utils/currency';
import { addDays, formatDateKey, getDDayLabel, getTripNightsAndDays } from '../utils/date';
import { getDestinationPhoto } from '../utils/travelPhotos';
import { Button } from './ui/Primitives';
import { Icon } from './ui/Icons';

export type AppTab = 'prep' | 'plan' | 'live' | 'done' | 'chat' | 'settings';

interface TripSwitcherBarProps {
  currentStage: TripStage;
  onNavigateTab: (tab: AppTab) => void;
}

/**
 * Instagram-style ultra-clean single-line top bar:
 * Left: active trip switcher ("도쿄 3박 4일 ▾")
 * Right: D-day pill + "+" quick trip modal trigger
 */
export const TripSwitcherBar: React.FC<TripSwitcherBarProps> = ({ onNavigateTab }) => {
  const {
    state,
    activeTrip,
    aiConfig,
    isRefreshingRates,
    selectTrip,
    createTrip,
    updateTrip,
    deleteTrip,
    refreshExchangeRates,
  } = useApp();

  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState<'list' | 'create' | 'edit'>('list');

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

  const openCreateForm = () => {
    setMode('create');
    setTitle('');
    setDestination('');
    setCountry('');
    setStartDate(addDays(formatDateKey(), 14));
    setEndDate(addDays(formatDateKey(), 17));
    setCurrency('JPY');
    setRate(String(state.exchangeRateCache?.ratesToKRW?.JPY ?? 9.3));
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
      Alert.alert('여행지 입력', '여행지를 입력해주세요.');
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
        <Pressable
          onPress={() => {
            setMode('list');
            setModalOpen(true);
          }}
          style={styles.leftPicker}
        >
          <Text style={styles.tripTitle} numberOfLines={2}>
            {activeTrip.title}
          </Text>
          <Icon name="chevronDown" size={16} color={colors.textSecondary} />
        </Pressable>

        <View style={styles.rightCluster}>
          <Text style={styles.ddayText}>{dday}</Text>
          {aiConfig.demoMode ? (
            <Pressable onPress={() => onNavigateTab('settings')} style={styles.demoChip}>
              <Text style={styles.demoChipText}>AI 연결</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => {
              openCreateForm();
              setModalOpen(true);
            }}
            accessibilityLabel="새 여행 만들기"
            accessibilityRole="button"
            style={styles.plusBtn}
            hitSlop={8}
          >
            <Icon name="plus" size={19} color={colors.white} />
          </Pressable>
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
                  ? '내 여행'
                  : mode === 'create'
                    ? '새 여행 만들기'
                    : '여행 설정 수정'}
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
                        <Image
                          source={{ uri: getDestinationPhoto(t.destination, t.country) }}
                          style={styles.tripThumb}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.tripRowTitle}>{t.title}</Text>
                          <Text style={styles.tripRowSub}>
                            {t.destination} · {tDur.label} · {t.companions.length}명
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
                      title="+ 새 여행"
                      size="sm"
                      onPress={openCreateForm}
                      style={{ flex: 1 }}
                    />
                  </View>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  <View style={styles.twoCol}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>여행지 *</Text>
                      <TextInput
                        value={destination}
                        onChangeText={setDestination}
                        placeholder="예: 오사카, 제주"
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

                  <View>
                    <Text style={styles.label}>여행 이름</Text>
                    <TextInput
                      value={title}
                      onChangeText={setTitle}
                      placeholder="예: 오사카 3박 4일"
                      placeholderTextColor={colors.textMuted}
                      style={styles.input}
                    />
                  </View>

                  <View style={styles.twoCol}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>출발일</Text>
                      <TextInput
                        value={startDate}
                        onChangeText={setStartDate}
                        placeholder="2026-12-30"
                        placeholderTextColor={colors.textMuted}
                        style={styles.input}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>도착일</Text>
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
                    <Text style={styles.label}>통화</Text>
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
                                {c.code}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </ScrollView>
                  </View>

                  <View style={styles.twoCol}>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <Text style={styles.label}>환율 (1 {currency})</Text>
                        {currency !== 'KRW' ? (
                          <Pressable
                            onPress={async () => {
                              await refreshExchangeRates(true);
                              const live = state.exchangeRateCache?.ratesToKRW?.[currency];
                              if (live) setRate(String(live));
                            }}
                          >
                            <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '600' }}>
                              {isRefreshingRates ? '...' : '실시간'}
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
                    <Text style={styles.label}>함께 가는 사람 (쉼표 구분)</Text>
                    <TextInput
                      value={companionsText}
                      onChangeText={setCompanionsText}
                      placeholder="나, 민지"
                      placeholderTextColor={colors.textMuted}
                      style={styles.input}
                    />
                  </View>

                  <View style={styles.modalBtnRow}>
                    <Button
                      title="뒤로"
                      variant="secondary"
                      size="sm"
                      onPress={() => setMode('list')}
                      style={{ flex: 1 }}
                    />
                    <Button
                      title={mode === 'create' ? '만들기' : '저장'}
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.bg,
    paddingHorizontal: spacing.lg,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceBorder,
    gap: 10,
  },
  leftPicker: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  tripTitle: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.4,
    flexShrink: 1,
  },
  rightCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  ddayText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  demoChip: {
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  demoChipText: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '600',
  },
  plusBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
    padding: 10,
    borderRadius: radii.lg,
    backgroundColor: colors.surfaceElevated,
    gap: 12,
  },
  tripRowActive: {
    borderWidth: 1,
    borderColor: colors.primary,
  },
  tripThumb: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: colors.surfaceMuted,
  },
  tripRowTitle: {
    color: colors.white,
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
    marginTop: 10,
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
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 14,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceElevated,
  },
  chipActive: {
    backgroundColor: colors.white,
  },
  chipText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextActive: {
    color: colors.black,
    fontWeight: '700',
  },
});
