import React, { useMemo, useState } from 'react';
import {
  Alert,
  Image,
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
import { ExpenseCategory, PhotoCategory, PostTripCategory } from '../types';
import {
  generatePhotoDiaryCaptionWithAI,
  generateWrapUpReportWithAI,
} from '../services/ai/client';
import { computeBudgetSummary, formatKRW } from '../utils/currency';
import { computeSettlement } from '../utils/settlement';
import { buildFullTripExportText, getTransferKey } from '../utils/tripAnalytics';
import {
  EXPENSE_CATEGORY_LABELS,
  PHOTO_CATEGORY_LABELS,
  POST_TRIP_CATEGORY_LABELS,
} from '../utils/tripDefaults';
import { AppTab, TripSwitcherBar } from '../components/TripSwitcherBar';
import { Button, Card, ProgressBar, SectionHeader } from '../components/ui/Primitives';
import { Icon } from '../components/ui/Icons';
import { ExternalAIHandoffBar } from '../components/ExternalAIHandoffBar';

const PHOTO_CATS: PhotoCategory[] = ['scenery', 'food', 'people', 'receipt', 'etc'];
const POST_CATS: PostTripCategory[] = ['settlement', 'photo', 'admin', 'laundry', 'review'];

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

  const [subTab, setSubTab] = useState<'settle' | 'photos' | 'cleanup'>('settle');
  const [shareMsg, setShareMsg] = useState<string | null>(null);

  // Photos
  const [bestOnly, setBestOnly] = useState(false);
  const [showPhotoForm, setShowPhotoForm] = useState(false);
  const [photoCat, setPhotoCat] = useState<PhotoCategory>('scenery');
  const [photoCaption, setPhotoCaption] = useState('');
  const [diaryCaption, setDiaryCaption] = useState<string | null>(null);
  const [generatingCaption, setGeneratingCaption] = useState(false);

  // Post-trip tasks & report
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskCat, setNewTaskCat] = useState<PostTripCategory>('photo');
  const [generatingReport, setGeneratingReport] = useState(false);

  const budget = useMemo(
    () => computeBudgetSummary(activeTrip.expenses, activeTrip.totalBudgetKRW),
    [activeTrip.expenses, activeTrip.totalBudgetKRW]
  );

  const settlement = useMemo(
    () => computeSettlement(activeTrip.expenses, activeTrip.companions),
    [activeTrip.expenses, activeTrip.companions]
  );

  const categoryBreakdown = useMemo(
    () =>
      (Object.keys(budget.byCategory) as ExpenseCategory[])
        .map((cat) => ({ cat, amount: budget.byCategory[cat] }))
        .filter((x) => x.amount > 0)
        .sort((a, b) => b.amount - a.amount),
    [budget.byCategory]
  );

  const doneTasksCount = useMemo(
    () => activeTrip.postTripTasks.filter((t) => t.done).length,
    [activeTrip.postTripTasks]
  );

  const filteredPhotos = useMemo(
    () => (bestOnly ? activeTrip.photos.filter((p) => p.isBestShot) : activeTrip.photos),
    [activeTrip.photos, bestOnly]
  );

  const shareText = async (title: string, text: string) => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(text);
        setShareMsg('클립보드에 복사했어요.');
        return;
      } catch {
        // fall through
      }
    }
    try {
      await Share.share({ title, message: text });
    } catch {
      // ignore cancel
    }
  };

  const handleShareSettlement = () => {
    const lines = [
      `[${activeTrip.title} 정산]`,
      `총 지출: ${formatKRW(settlement.totalKRW)} (${activeTrip.expenses.length}건)`,
      '',
      ...settlement.balances.map(
        (b) =>
          `- ${b.name}: 결제 ${formatKRW(b.paidKRW)} / 부담 ${formatKRW(b.shareKRW)}`
      ),
      '',
      '송금 안내:',
      ...(settlement.transfers.length > 0
        ? settlement.transfers.map((t) => `- ${t.from} → ${t.to} ${formatKRW(t.amountKRW)}`)
        : ['- 추가 송금 없음']),
    ];
    shareText(`${activeTrip.title} 정산`, lines.join('\n'));
  };

  const handlePickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('권한 필요', '앨범 접근 권한을 허용해주세요.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      allowsMultipleSelection: true,
      quality: 0.75,
      selectionLimit: 10,
    });
    if (res.canceled || !res.assets?.length) return;

    for (const asset of res.assets) {
      addTripPhoto({
        uri: asset.uri,
        caption: photoCaption.trim() || `${activeTrip.destination} 추억`,
        category: photoCat,
        isBestShot: false,
      });
    }
    setPhotoCaption('');
    setShowPhotoForm(false);
  };

  const handleAddTask = () => {
    if (!newTaskTitle.trim()) return;
    addPostTripTask({
      category: newTaskCat,
      title: newTaskTitle.trim(),
      done: false,
    });
    setNewTaskTitle('');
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
    } catch (err) {
      Alert.alert('생성 실패', err instanceof Error ? err.message : '캡션 생성에 실패했습니다.');
    } finally {
      setGeneratingCaption(false);
    }
  };

  const handleGenerateWrapUp = async () => {
    setGeneratingReport(true);
    try {
      const report = await generateWrapUpReportWithAI({
        config: aiConfig,
        state,
        trip: activeTrip,
        persona: activePersona,
      });
      setWrapUpReport(report);
    } catch (err) {
      Alert.alert('생성 실패', err instanceof Error ? err.message : '리포트 생성에 실패했습니다.');
    } finally {
      setGeneratingReport(false);
    }
  };

  const report = activeTrip.wrapUpReport;

  return (
    <View style={styles.root}>
      <TripSwitcherBar currentStage="done" onNavigateTab={onNavigate} />

      {/* Clean 3-tab underline bar so Stage 4 stays super light & calm */}
      <View style={styles.subTabBar}>
        <Pressable
          onPress={() => setSubTab('settle')}
          style={[styles.subTab, subTab === 'settle' && styles.subTabActive]}
        >
          <Text style={[styles.subTabText, subTab === 'settle' && styles.subTabTextActive]}>
            정산
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setSubTab('photos')}
          style={[styles.subTab, subTab === 'photos' && styles.subTabActive]}
        >
          <Text style={[styles.subTabText, subTab === 'photos' && styles.subTabTextActive]}>
            사진 ({activeTrip.photos.length})
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setSubTab('cleanup')}
          style={[styles.subTab, subTab === 'cleanup' && styles.subTabActive]}
        >
          <Text style={[styles.subTabText, subTab === 'cleanup' && styles.subTabTextActive]}>
            마무리 ({doneTasksCount}/{activeTrip.postTripTasks.length})
          </Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {subTab === 'settle' ? (
          <>
            <Card>
              <SectionHeader
                title="송금 가이드"
                subtitle={`총 ${formatKRW(settlement.totalKRW)} · ${activeTrip.companions.length}명`}
                right={
                  <Pressable onPress={handleShareSettlement} hitSlop={6}>
                    <Text style={styles.linkText}>복사 · 공유</Text>
                  </Pressable>
                }
              />
              {shareMsg ? <Text style={styles.notice}>{shareMsg}</Text> : null}

              {settlement.transfers.length === 0 ? (
                <Text style={styles.okText}>정산 완료 · 보낼 금액이 없어요.</Text>
              ) : (
                <View>
                  {settlement.transfers.map((t, idx) => {
                    const key = getTransferKey(t);
                    const paid = (activeTrip.settledTransferKeys ?? []).includes(key);
                    return (
                      <Pressable
                        key={key}
                        onPress={() => toggleSettledTransfer(key)}
                        style={[styles.transferRow, idx > 0 && styles.rowBorder]}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                          <View style={[styles.checkCircle, paid && styles.checkCircleOn]}>
                            {paid ? <Icon name="check" size={12} color={colors.white} /> : null}
                          </View>
                          <Text
                            style={[
                              styles.transferPeople,
                              paid && { textDecorationLine: 'line-through', color: colors.textMuted },
                            ]}
                          >
                            {t.from} → {t.to}
                          </Text>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text
                            style={[
                              styles.transferAmt,
                              paid && { textDecorationLine: 'line-through', color: colors.textMuted },
                            ]}
                          >
                            {formatKRW(t.amountKRW)}
                          </Text>
                          {paid ? <Text style={styles.paidLabel}>송금 완료</Text> : null}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </Card>

            <Card>
              <SectionHeader title="멤버별 내역" />
              {settlement.balances.map((b, idx) => (
                <View key={b.name} style={[styles.simpleRow, idx > 0 && styles.rowBorder]}>
                  <Text style={styles.rowMain}>{b.name}</Text>
                  <Text style={styles.rowSub}>
                    결제 {formatKRW(b.paidKRW)} · 부담 {formatKRW(b.shareKRW)}
                  </Text>
                  <Text
                    style={[
                      styles.netText,
                      {
                        color:
                          b.netKRW > 10
                            ? colors.success
                            : b.netKRW < -10
                              ? colors.danger
                              : colors.textMuted,
                      },
                    ]}
                  >
                    {b.netKRW > 0 ? `+${formatKRW(b.netKRW)}` : formatKRW(b.netKRW)}
                  </Text>
                </View>
              ))}
            </Card>

            {categoryBreakdown.length > 0 ? (
              <Card style={{ borderBottomWidth: 0 }}>
                <SectionHeader title="카테고리별 지출" />
                <View style={{ gap: 10 }}>
                  {categoryBreakdown.map(({ cat, amount }) => {
                    const pct =
                      budget.totalSpentKRW > 0
                        ? Math.round((amount / budget.totalSpentKRW) * 100)
                        : 0;
                    return (
                      <View key={cat} style={{ gap: 4 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Text style={styles.catLabel}>{EXPENSE_CATEGORY_LABELS[cat]}</Text>
                          <Text style={styles.rowSub}>
                            {formatKRW(amount)} ({pct}%)
                          </Text>
                        </View>
                        <ProgressBar
                          value={amount}
                          max={Math.max(1, budget.totalSpentKRW)}
                          height={3}
                        />
                      </View>
                    );
                  })}
                </View>
              </Card>
            ) : null}
          </>
        ) : null}

        {subTab === 'photos' ? (
          <Card style={{ borderBottomWidth: 0 }}>
            <SectionHeader
              title="여행 사진 · 베스트컷"
              subtitle={`베스트컷 ${activeTrip.photos.filter((p) => p.isBestShot).length}장`}
              right={
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <Pressable onPress={() => setBestOnly((v) => !v)} hitSlop={6}>
                    <Text style={styles.mutedLink}>{bestOnly ? '전체' : '★ 베스트만'}</Text>
                  </Pressable>
                  <Pressable onPress={() => setShowPhotoForm((v) => !v)} hitSlop={6}>
                    <Text style={styles.linkText}>{showPhotoForm ? '닫기' : '+ 추가'}</Text>
                  </Pressable>
                </View>
              }
            />

            {showPhotoForm ? (
              <View style={styles.photoForm}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {PHOTO_CATS.map((c) => {
                      const active = photoCat === c;
                      return (
                        <Pressable
                          key={c}
                          onPress={() => setPhotoCat(c)}
                          style={[styles.pill, active && styles.pillActive]}
                        >
                          <Text style={[styles.pillText, active && styles.pillTextActive]}>
                            {PHOTO_CATEGORY_LABELS[c]}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </ScrollView>
                <TextInput
                  value={photoCaption}
                  onChangeText={setPhotoCaption}
                  placeholder="캡션 (예: 시부야 노을)"
                  placeholderTextColor={colors.textMuted}
                  style={styles.input}
                />
                <Button title="앨범에서 사진 선택" size="sm" onPress={handlePickPhoto} />
              </View>
            ) : null}

            {filteredPhotos.length === 0 ? (
              <View style={{ alignItems: 'center', paddingVertical: 28, gap: 12 }}>
                <Text style={styles.emptyText}>
                  {bestOnly
                    ? '★ 버튼으로 베스트컷을 찜해보세요.'
                    : '여행 사진과 영수증을 깔끔하게 모아두세요.'}
                </Text>
                {!bestOnly ? (
                  <Button title="+ 앨범에서 사진 불러오기" size="sm" onPress={handlePickPhoto} />
                ) : null}
              </View>
            ) : (
              <View style={styles.photoGrid}>
                {filteredPhotos.map((p) => (
                  <View key={p.id} style={styles.photoCard}>
                    <Image source={{ uri: p.uri }} style={styles.photoImg} />
                    <View style={styles.photoFooter}>
                      <Text style={styles.photoCaption} numberOfLines={1}>
                        {p.caption}
                      </Text>
                      <Pressable
                        onPress={() => updateTripPhoto(p.id, { isBestShot: !p.isBestShot })}
                        hitSlop={6}
                      >
                        <Icon
                          name="star"
                          size={15}
                          color={p.isBestShot ? colors.warning : colors.textMuted}
                          filled={p.isBestShot}
                        />
                      </Pressable>
                      <Pressable onPress={() => deleteTripPhoto(p.id)} hitSlop={6}>
                        <Icon name="trash" size={14} color={colors.textMuted} />
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {/* Clean AI SNS / Diary Caption Generator */}
            <View style={styles.captionSection}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.catLabel}>AI 여행 일기 · SNS 캡션</Text>
                <Pressable onPress={handleGenerateCaption} disabled={generatingCaption} hitSlop={6}>
                  <Text style={styles.linkText}>
                    {generatingCaption ? '작성 중...' : diaryCaption ? '다시 쓰기' : '자동 생성'}
                  </Text>
                </Pressable>
              </View>
              {diaryCaption ? (
                <View style={styles.captionBox}>
                  <Text style={styles.captionText}>{diaryCaption}</Text>
                  <Pressable
                    onPress={() => shareText(`${activeTrip.title} 캡션`, diaryCaption)}
                    style={{ alignSelf: 'flex-end', marginTop: 6 }}
                  >
                    <Text style={styles.linkText}>캡션 복사</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          </Card>
        ) : null}

        {subTab === 'cleanup' ? (
          <>
            {/* Compact Archive Summary Strip */}
            <Card>
              <View style={styles.archiveStrip}>
                <View style={styles.archiveCol}>
                  <Text style={styles.archiveLbl}>총 지출</Text>
                  <Text style={styles.archiveVal}>{formatKRW(budget.totalSpentKRW)}</Text>
                </View>
                <View style={styles.archiveDiv} />
                <View style={styles.archiveCol}>
                  <Text style={styles.archiveLbl}>1인 평균</Text>
                  <Text style={styles.archiveVal}>
                    {formatKRW(
                      Math.round(budget.totalSpentKRW / Math.max(1, activeTrip.companions.length))
                    )}
                  </Text>
                </View>
                <View style={styles.archiveDiv} />
                <View style={styles.archiveCol}>
                  <Text style={styles.archiveLbl}>베스트컷</Text>
                  <Text style={styles.archiveVal}>
                    {activeTrip.photos.filter((p) => p.isBestShot).length}장
                  </Text>
                </View>
              </View>
              <Button
                title="전체 여행 기록 복사 (일정 · 지출 · 정산)"
                variant="secondary"
                size="sm"
                onPress={() =>
                  shareText(activeTrip.title, buildFullTripExportText(activeTrip))
                }
                style={{ marginTop: 12 }}
              />
            </Card>

            <Card>
              <SectionHeader
                title="여행 후 정리"
                subtitle={`${doneTasksCount}/${activeTrip.postTripTasks.length} 완료`}
              />
              <ProgressBar
                value={doneTasksCount}
                max={Math.max(1, activeTrip.postTripTasks.length)}
                color={colors.success}
                height={3}
              />

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 14, marginBottom: 8 }}>
                <TextInput
                  value={newTaskTitle}
                  onChangeText={setNewTaskTitle}
                  placeholder="정리할 일 추가 (예: 로밍 해지, 세탁)"
                  placeholderTextColor={colors.textMuted}
                  onSubmitEditing={handleAddTask}
                  style={[styles.input, { flex: 1 }]}
                />
                <Button title="추가" size="sm" onPress={handleAddTask} />
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {POST_CATS.map((c) => {
                    const active = newTaskCat === c;
                    return (
                      <Pressable
                        key={c}
                        onPress={() => setNewTaskCat(c)}
                        style={[styles.pill, active && styles.pillActive]}
                      >
                        <Text style={[styles.pillText, active && styles.pillTextActive]}>
                          {POST_TRIP_CATEGORY_LABELS[c]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>

              {activeTrip.postTripTasks.map((task, idx) => (
                <View key={task.id} style={[styles.taskRow, idx > 0 && styles.rowBorder]}>
                  <Pressable onPress={() => togglePostTripTask(task.id)} style={styles.taskCheck}>
                    <View style={[styles.checkCircle, task.done && styles.checkCircleOn]}>
                      {task.done ? <Icon name="check" size={12} color={colors.white} /> : null}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.rowMain,
                          task.done && { textDecorationLine: 'line-through', color: colors.textMuted },
                        ]}
                      >
                        {task.title}
                      </Text>
                      <Text style={styles.rowSub}>{POST_TRIP_CATEGORY_LABELS[task.category]}</Text>
                    </View>
                  </Pressable>
                  <Pressable onPress={() => deletePostTripTask(task.id)} hitSlop={8}>
                    <Icon name="trash" size={14} color={colors.textMuted} />
                  </Pressable>
                </View>
              ))}
            </Card>

            <Card style={{ borderBottomWidth: 0 }}>
              <SectionHeader
                title="AI 여행 결산 · 회고"
                subtitle="지출·정산·추억 한 장 요약"
              />
              <Button
                title={report ? '결산 다시 작성' : 'AI 여행 결산 만들기'}
                loading={generatingReport}
                onPress={handleGenerateWrapUp}
              />

              {report ? (
                <View style={styles.reportWrap}>
                  <Text style={styles.reportHeadline}>{report.headline}</Text>
                  <Text style={styles.reportSummary}>{report.summary}</Text>
                  {report.highlights.map((h, i) => (
                    <Text key={i} style={styles.reportHighlight}>
                      · {h}
                    </Text>
                  ))}
                  <Text style={styles.reportSub}>지출: {report.spendingInsight}</Text>
                  <Text style={styles.reportSub}>다음 여행: {report.nextTripTip}</Text>
                  <Button
                    title="결산 복사 · 공유"
                    variant="secondary"
                    size="sm"
                    onPress={() =>
                      shareText(
                        report.headline,
                        `${report.headline}\n\n${report.summary}\n\n${report.highlights
                          .map((h) => `- ${h}`)
                          .join('\n')}\n\n${report.spendingInsight}\n${report.nextTripTip}`
                      )
                    }
                  />
                </View>
              ) : null}

              <ExternalAIHandoffBar
                taskTitle={`${activeTrip.title} 여행 결산`}
                taskInstruction={`이번 ${activeTrip.title} 여행의 지출·정산·일정을 바탕으로 여행 회고록을 정리해줘.`}
              />
            </Card>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { flex: 1 },
  content: { paddingBottom: 32 },
  subTabBar: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceBorder,
  },
  subTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  subTabActive: { borderBottomColor: colors.white },
  subTabText: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  subTabTextActive: { color: colors.white, fontWeight: '700' },
  linkText: { color: colors.primary, fontSize: 13, fontWeight: '600' },
  mutedLink: { color: colors.textSecondary, fontSize: 12, fontWeight: '500' },
  notice: { color: colors.success, fontSize: 12, marginBottom: 8 },
  okText: { color: colors.success, fontSize: 13, fontWeight: '600', paddingVertical: 6 },
  rowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.surfaceBorder,
  },
  transferRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
  },
  transferPeople: { color: colors.white, fontSize: 15, fontWeight: '700' },
  transferAmt: { color: colors.primary, fontSize: 16, fontWeight: '800' },
  simpleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    gap: 10,
  },
  rowMain: { color: colors.text, fontSize: 13, fontWeight: '600', minWidth: 44 },
  rowSub: { color: colors.textMuted, fontSize: 11, flex: 1 },
  netText: { fontSize: 13, fontWeight: '700' },
  catLabel: { color: colors.text, fontSize: 12, fontWeight: '600' },
  photoForm: {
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
  emptyText: { color: colors.textMuted, fontSize: 13, textAlign: 'center' },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  photoCard: {
    width: '48%',
    backgroundColor: colors.surfaceSheet,
    borderRadius: radii.sm,
    overflow: 'hidden',
  },
  photoImg: { width: '100%', height: 136, backgroundColor: colors.surfaceElevated },
  photoFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 8,
  },
  photoCaption: { flex: 1, color: colors.text, fontSize: 12, fontWeight: '500' },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
  },
  taskCheck: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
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
  reportWrap: { marginTop: 14, gap: 8 },
  reportHeadline: { color: colors.white, fontSize: 16, fontWeight: '700' },
  reportSummary: { color: colors.text, fontSize: 13, lineHeight: 20 },
  reportHighlight: { color: colors.primary, fontSize: 12, lineHeight: 18 },
  reportSub: { color: colors.textSecondary, fontSize: 12, lineHeight: 18 },
  paidLabel: { color: colors.success, fontSize: 10, fontWeight: '700', marginTop: 2 },
  captionSection: {
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.surfaceBorder,
    gap: 8,
  },
  captionBox: {
    backgroundColor: colors.surfaceSheet,
    borderRadius: radii.sm,
    padding: 12,
  },
  captionText: { color: colors.text, fontSize: 12, lineHeight: 19 },
  archiveStrip: { flexDirection: 'row', alignItems: 'center' },
  archiveCol: { flex: 1, alignItems: 'center' },
  archiveDiv: { width: StyleSheet.hairlineWidth, height: 26, backgroundColor: colors.surfaceBorder },
  archiveLbl: { color: colors.textMuted, fontSize: 11 },
  archiveVal: { color: colors.white, fontSize: 14, fontWeight: '700', marginTop: 3 },
});
