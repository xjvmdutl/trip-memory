import { PhotoShade } from '../components/ui/PhotoShade';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Image,
  ImageBackground,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { colors, radii, spacing } from '../theme/tokens';
import { useApp } from '../store/AppContext';
import {
  generatePhotoDiaryCaptionWithAI,
  generateWrapUpReportWithAI,
} from '../services/ai/client';
import { computeBudgetSummary, formatKRW } from '../utils/currency';
import { computeSettlement } from '../utils/settlement';
import { buildFullTripExportText, getTransferKey } from '../utils/tripAnalytics';
import { POST_TRIP_CATEGORY_LABELS } from '../utils/tripDefaults';
import { getDestinationPhoto } from '../utils/travelPhotos';
import { AppTab, TripSwitcherBar } from '../components/TripSwitcherBar';
import { Button } from '../components/ui/Primitives';
import { Icon } from '../components/ui/Icons';

export const DoneScreen: React.FC<{ onNavigate: (tab: AppTab) => void }> = ({ onNavigate }) => {
  const {
    state,
    aiConfig,
    activePersona,
    activeTrip,
    addPostTripTask,
    togglePostTripTask,
    deletePostTripTask,
    addTripPhoto,
    updateTripPhoto,
    deleteTripPhoto,
    toggleSettledTransfer,
    setWrapUpReport,
  } = useApp();

  const [subTab, setSubTab] = useState<'photos' | 'settle' | 'cleanup'>('photos');
  const [bestOnly, setBestOnly] = useState(false);
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const [diaryCaption, setDiaryCaption] = useState<string | null>(null);
  const [generatingCaption, setGeneratingCaption] = useState(false);
  const [generatingReport, setGeneratingReport] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');

  const budget = useMemo(
    () => computeBudgetSummary(activeTrip.expenses, activeTrip.totalBudgetKRW),
    [activeTrip.expenses, activeTrip.totalBudgetKRW]
  );
  const settlement = useMemo(
    () => computeSettlement(activeTrip.expenses, activeTrip.companions),
    [activeTrip.expenses, activeTrip.companions]
  );
  const heroPhoto = useMemo(
    () =>
      activeTrip.photos.find((p) => p.isBestShot)?.uri ||
      activeTrip.photos[0]?.uri ||
      getDestinationPhoto(activeTrip.destination, activeTrip.country),
    [activeTrip.photos, activeTrip.destination, activeTrip.country]
  );

  const perPerson = Math.round(budget.totalSpentKRW / Math.max(1, activeTrip.companions.length));
  const doneTasks = activeTrip.postTripTasks.filter((t) => t.done).length;
  const filteredPhotos = bestOnly
    ? activeTrip.photos.filter((p) => p.isBestShot)
    : activeTrip.photos;

  const shareText = async (title: string, text: string) => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(text);
        setShareMsg('복사 완료! 카톡·인스타에 바로 붙여넣으세요.');
        return;
      } catch {
        // fall through
      }
    }
    try {
      await Share.share({ title, message: text });
    } catch {
      // ignore
    }
  };

  const handlePickPhotos = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('권한 필요', '앨범 접근 권한을 허용해주세요.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      allowsMultipleSelection: true,
      quality: 0.75,
      selectionLimit: 12,
    });
    if (res.canceled || !res.assets?.length) return;
    for (const asset of res.assets) {
      addTripPhoto({
        uri: asset.uri,
        caption: `${activeTrip.destination} 추억`,
        category: 'scenery',
        isBestShot: false,
      });
    }
  };

  const handleGenerateCaption = async () => {
    setGeneratingCaption(true);
    try {
      const res = await generatePhotoDiaryCaptionWithAI({
        config: aiConfig,
        state,
        trip: activeTrip,
        persona: activePersona,
      });
      setDiaryCaption(res.caption);
    } finally {
      setGeneratingCaption(false);
    }
  };

  const handleGenerateReport = async () => {
    setGeneratingReport(true);
    try {
      const report = await generateWrapUpReportWithAI({
        config: aiConfig,
        state,
        trip: activeTrip,
        persona: activePersona,
      });
      setWrapUpReport(report);
    } finally {
      setGeneratingReport(false);
    }
  };

  const report = activeTrip.wrapUpReport;

  return (
    <View style={styles.root}>
      <TripSwitcherBar currentStage="done" onNavigateTab={onNavigate} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Visual Cover Banner */}
        <View style={styles.topSection}>
          <ImageBackground
            source={{ uri: heroPhoto }}
            style={styles.cover}
            imageStyle={{ borderRadius: 22 }}
          >
            <PhotoShade />
            <View style={styles.coverScrim}>
              <Text style={styles.coverTag}>여행 기록</Text>
              <View>
                <Text style={styles.coverTitle}>{activeTrip.destination} 여행</Text>
                <Text style={styles.coverSub}>
                  총 {formatKRW(budget.totalSpentKRW)} · 1인 {formatKRW(perPerson)} · 사진{' '}
                  {activeTrip.photos.length}장
                </Text>
              </View>
            </View>
          </ImageBackground>

          {shareMsg ? <Text style={styles.shareMsg}>{shareMsg}</Text> : null}

          {/* Clean 3-Tab Switch */}
          <View style={styles.segBar}>
            <Pressable
              onPress={() => setSubTab('photos')}
              style={[styles.segBtn, subTab === 'photos' && styles.segBtnActive]}
            >
              <Text style={[styles.segText, subTab === 'photos' && styles.segTextActive]}>
                사진첩 ({activeTrip.photos.length})
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setSubTab('settle')}
              style={[styles.segBtn, subTab === 'settle' && styles.segBtnActive]}
            >
              <Text style={[styles.segText, subTab === 'settle' && styles.segTextActive]}>
                정산
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setSubTab('cleanup')}
              style={[styles.segBtn, subTab === 'cleanup' && styles.segBtnActive]}
            >
              <Text style={[styles.segText, subTab === 'cleanup' && styles.segTextActive]}>
                마무리 ({doneTasks}/{activeTrip.postTripTasks.length})
              </Text>
            </Pressable>
          </View>
        </View>

        {/* 1. Instagram-Style Photo Grid */}
        {subTab === 'photos' ? (
          <View style={styles.bodyPad}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button title="+ 사진 올리기" onPress={handlePickPhotos} style={{ flex: 1 }} />
              <Button
                title={bestOnly ? '전체 보기' : '★ 베스트'}
                variant="secondary"
                onPress={() => setBestOnly((v) => !v)}
              />
            </View>

            {filteredPhotos.length === 0 ? (
              <Pressable onPress={bestOnly ? () => setBestOnly(false) : handlePickPhotos} style={styles.photoEmpty}>
                <Icon name="image" size={30} color={colors.textMuted} />
                <Text style={styles.emptyTitle}>{bestOnly ? '아직 베스트컷이 없어요' : '첫 여행 사진을 추가해 보세요'}</Text>
                <Text style={styles.emptySub}>사진에 별을 눌러 베스트컷을 모아보세요</Text>
              </Pressable>
            ) : (
              <View style={styles.igGrid}>
                {filteredPhotos.map((p) => (
                  <View key={p.id} style={styles.igTile}>
                    <Image source={{ uri: p.uri }} style={styles.igPhoto} />
                    <Pressable
                      onPress={() => updateTripPhoto(p.id, { isBestShot: !p.isBestShot })}
                      style={styles.igStarBtn}
                      hitSlop={6}
                    >
                      <Icon
                        name="star"
                        size={14}
                        color={p.isBestShot ? colors.warning : colors.white}
                        filled={p.isBestShot}
                      />
                    </Pressable>
                    <Pressable
                      onPress={() => deleteTripPhoto(p.id)}
                      style={styles.igDelBtn}
                      hitSlop={6}
                    >
                      <Icon name="close" size={12} color={colors.white} />
                    </Pressable>
                  </View>
                ))}
              </View>
            )}

            <View style={styles.cardBox}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.cardTitle}>✨ AI 인스타 · 일기 캡션</Text>
                <Pressable onPress={handleGenerateCaption} disabled={generatingCaption} hitSlop={6}>
                  <Text style={styles.linkText}>
                    {generatingCaption ? '쓰는 중...' : diaryCaption ? '다시 쓰기' : '만들기'}
                  </Text>
                </Pressable>
              </View>
              {diaryCaption ? (
                <>
                  <Text style={styles.bodyText}>{diaryCaption}</Text>
                  <Button
                    title="캡션 복사하기"
                    variant="secondary"
                    size="sm"
                    onPress={() => shareText(`${activeTrip.title} 캡션`, diaryCaption)}
                  />
                </>
              ) : null}
            </View>
          </View>
        ) : null}

        {/* 2. Ultra-Simple Settlement */}
        {subTab === 'settle' ? (
          <View style={styles.bodyPad}>
            <View style={styles.cardBox}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.cardTitle}>누가 얼마 보내야 할까?</Text>
                <Pressable
                  onPress={() =>
                    shareText(
                      `${activeTrip.title} 정산`,
                      `[${activeTrip.title} 정산 · 총 ${formatKRW(settlement.totalKRW)}]\n` +
                        (settlement.transfers.length > 0
                          ? settlement.transfers
                              .map((t) => `- ${t.from} → ${t.to} ${formatKRW(t.amountKRW)}`)
                              .join('\n')
                          : '추가 송금 없음!')
                    )
                  }
                  hitSlop={6}
                >
                  <Text style={styles.linkText}>카톡 복사</Text>
                </Pressable>
              </View>

              {settlement.transfers.length === 0 ? (
                <Text style={{ color: colors.success, fontSize: 14, fontWeight: '700' }}>
                  정산 완료! 서로 보낼 돈이 없어요 🎉
                </Text>
              ) : (
                settlement.transfers.map((t) => {
                  const key = getTransferKey(t);
                  const paid = (activeTrip.settledTransferKeys ?? []).includes(key);
                  return (
                    <Pressable
                      key={key}
                      onPress={() => toggleSettledTransfer(key)}
                      style={[styles.transferCard, paid && { opacity: 0.55 }]}
                    >
                      <View style={[styles.checkCircle, paid && styles.checkCircleOn]}>
                        {paid ? <Icon name="check" size={14} color={colors.white} /> : null}
                      </View>
                      <Text
                        style={[
                          styles.transferPeople,
                          paid && { textDecorationLine: 'line-through' },
                        ]}
                      >
                        {t.from} → {t.to}
                      </Text>
                      <Text style={styles.transferAmt}>{formatKRW(t.amountKRW)}</Text>
                    </Pressable>
                  );
                })
              )}
            </View>

            <View style={styles.cardBox}>
              <Text style={styles.cardTitle}>멤버별 사용 금액</Text>
              {settlement.balances.map((b) => (
                <View key={b.name} style={styles.balanceRow}>
                  <Text style={styles.balanceName}>{b.name}</Text>
                  <Text style={styles.emptySub}>결제 {formatKRW(b.paidKRW)}</Text>
                  <Text
                    style={{
                      color: b.netKRW >= 0 ? colors.success : colors.danger,
                      fontSize: 13,
                      fontWeight: '700',
                    }}
                  >
                    {b.netKRW >= 0 ? `+${formatKRW(b.netKRW)}` : formatKRW(b.netKRW)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {/* 3. Simple Post-Trip Cleanup & AI Wrap-up */}
        {subTab === 'cleanup' ? (
          <View style={styles.bodyPad}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                value={newTaskTitle}
                onChangeText={setNewTaskTitle}
                placeholder="정리할 일 추가 (예: 로밍 해지, 세탁)"
                placeholderTextColor={colors.textMuted}
                onSubmitEditing={() => {
                  if (!newTaskTitle.trim()) return;
                  addPostTripTask({ category: 'admin', title: newTaskTitle.trim(), done: false });
                  setNewTaskTitle('');
                }}
                style={[styles.input, { flex: 1 }]}
              />
              <Button
                title="추가"
                size="sm"
                onPress={() => {
                  if (!newTaskTitle.trim()) return;
                  addPostTripTask({ category: 'admin', title: newTaskTitle.trim(), done: false });
                  setNewTaskTitle('');
                }}
              />
            </View>

            {activeTrip.postTripTasks.map((task) => (
              <Pressable
                key={task.id}
                onPress={() => togglePostTripTask(task.id)}
                style={[styles.taskCard, task.done && { opacity: 0.55 }]}
              >
                <View style={[styles.checkCircle, task.done && styles.checkCircleOn]}>
                  {task.done ? <Icon name="check" size={14} color={colors.white} /> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.taskTitle,
                      task.done && { textDecorationLine: 'line-through' },
                    ]}
                  >
                    {task.title}
                  </Text>
                  <Text style={styles.emptySub}>{POST_TRIP_CATEGORY_LABELS[task.category]}</Text>
                </View>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    deletePostTripTask(task.id);
                  }}
                  hitSlop={8}
                >
                  <Icon name="trash" size={14} color={colors.textMuted} />
                </Pressable>
              </Pressable>
            ))}

            <View style={styles.cardBox}>
              <Text style={styles.cardTitle}>✨ AI 여행 회고록</Text>
              {report ? (
                <>
                  <Text style={{ color: colors.white, fontSize: 15, fontWeight: '800' }}>
                    {report.headline}
                  </Text>
                  <Text style={styles.bodyText}>{report.summary}</Text>
                </>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button
                  title={report ? '다시 쓰기' : '회고록 만들기'}
                  size="sm"
                  loading={generatingReport}
                  onPress={handleGenerateReport}
                  style={{ flex: 1 }}
                />
                <Button
                  title="전체 기록 복사"
                  variant="secondary"
                  size="sm"
                  onPress={() =>
                    shareText(activeTrip.title, buildFullTripExportText(activeTrip))
                  }
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { flex: 1 },
  content: { paddingBottom: 32, gap: 16 },
  topSection: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: 12 },
  cover: {
    minHeight: 168,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
  },
  coverScrim: {
    flex: 1,
    padding: 18,
    justifyContent: 'space-between',
  },
  coverTag: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(0,0,0,0.55)',
    color: colors.white,
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  coverTitle: { color: colors.white, fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  coverSub: { color: 'rgba(255,255,255,0.88)', fontSize: 13, fontWeight: '600', marginTop: 3 },
  shareMsg: { color: colors.success, fontSize: 12, textAlign: 'center', fontWeight: '600' },
  segBar: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceSheet,
    borderRadius: 14,
    padding: 4,
  },
  segBtn: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 11 },
  segBtnActive: { backgroundColor: colors.surfaceMuted },
  segText: { color: colors.textMuted, fontSize: 13, fontWeight: '700' },
  segTextActive: { color: colors.white },
  bodyPad: { paddingHorizontal: spacing.lg, gap: 12 },
  photoEmpty: {
    backgroundColor: colors.surfaceSheet,
    borderRadius: 20,
    padding: 36,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { color: colors.white, fontSize: 15, fontWeight: '700' },
  emptySub: { color: colors.textMuted, fontSize: 12, textAlign: 'center' },
  igGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  igTile: {
    width: '32.4%',
    aspectRatio: 1,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
  },
  igPhoto: { width: '100%', height: '100%' },
  igStarBtn: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    backgroundColor: 'rgba(0,0,0,0.55)',
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  igDelBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: 'rgba(0,0,0,0.55)',
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBox: {
    backgroundColor: colors.surfaceSheet,
    borderRadius: 18,
    padding: 16,
    gap: 10,
  },
  cardTitle: { color: colors.white, fontSize: 15, fontWeight: '800' },
  bodyText: { color: colors.textSecondary, fontSize: 13, lineHeight: 20 },
  linkText: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  transferCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surfaceElevated,
    padding: 13,
    borderRadius: 14,
  },
  transferPeople: { color: colors.white, fontSize: 15, fontWeight: '700', flex: 1 },
  transferAmt: { color: colors.primary, fontSize: 16, fontWeight: '800' },
  balanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  balanceName: { color: colors.white, fontSize: 14, fontWeight: '700', width: 56 },
  input: {
    backgroundColor: colors.surfaceSheet,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: colors.text,
    fontSize: 14,
  },
  taskCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surfaceSheet,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 16,
  },
  taskTitle: { color: colors.white, fontSize: 14, fontWeight: '600' },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.8,
    borderColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircleOn: { backgroundColor: colors.success, borderColor: colors.success },
});
