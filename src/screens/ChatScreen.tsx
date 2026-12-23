import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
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
import { ChatAppliedAction, ChatMessage } from '../types';
import { sendTravelChatWithAI } from '../services/ai/client';
import {
  describeSpeechInputError,
  isSpeechInputSupported,
  speakAsPersona,
  startListening,
  stopSpeaking,
  unlockWebSpeech,
} from '../services/voice/voice';
import { convertToKRW, formatCurrency, formatKRW, getCurrencyPreset } from '../utils/currency';
import { createId, formatDateKey } from '../utils/date';
import {
  buildTravelCheckIn,
  hasMessageOnDate,
  TravelChatAction,
} from '../utils/travelChat';
import { PersonaAvatar } from '../components/ui/Primitives';
import { Icon, StoryRing } from '../components/ui/Icons';
import { ExternalAIHandoffBar } from '../components/ExternalAIHandoffBar';

export const ChatScreen: React.FC = () => {
  const {
    state,
    aiConfig,
    activePersona,
    allPersonas,
    activeTrip,
    addChatMessage,
    updateChatMessage,
    clearChat,
    addExpense,
    deleteExpense,
    addPackingItem,
    deletePackingItem,
    addItineraryItem,
    deleteItineraryItem,
    addPrepItem,
    deletePrepItem,
    addTravelMemory,
    deleteTravelMemory,
  } = useApp();

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [attachedUri, setAttachedUri] = useState<string | undefined>(undefined);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const stopListenRef = useRef<(() => void) | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const personaById = (id: string) => allPersonas.find((p) => p.id === id);

  // Proactive local check-in once per day when chat opens
  useEffect(() => {
    const todayKey = formatDateKey();
    if (!hasMessageOnDate(state.chatMessages, todayKey)) {
      const checkIn = buildTravelCheckIn(state, activePersona);
      addChatMessage({
        id: createId('checkin'),
        role: 'assistant',
        content: checkIn.text,
        personaId: activePersona.id,
        createdAt: new Date().toISOString(),
        isCheckIn: true,
        suggestions: checkIn.suggestions,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
  }, [state.chatMessages.length]);

  useEffect(() => {
    return () => {
      stopSpeaking();
      stopListenRef.current?.();
    };
  }, []);

  const executeActions = (actions: TravelChatAction[]): ChatAppliedAction[] => {
    const applied: ChatAppliedAction[] = [];

    for (const act of actions) {
      if (act.type === 'log_expense') {
        const cur = act.currency || activeTrip.currency;
        const rate =
          cur === 'KRW'
            ? 1
            : cur === activeTrip.currency
              ? activeTrip.exchangeRateToKRW
              : getCurrencyPreset(cur).defaultRateToKRW;
        const amountKRW = convertToKRW(act.amountOriginal, rate);
        const refId = addExpense({
          date: formatDateKey(),
          title: act.title,
          category: act.category,
          amountOriginal: act.amountOriginal,
          currency: cur,
          amountKRW,
          paidBy: act.paidBy || activeTrip.companions[0] || '나',
          splitAmong: activeTrip.companions.length > 0 ? activeTrip.companions : ['나'],
          paymentMethod: 'card',
        });
        applied.push({
          kind: 'expense',
          label: `지출 기록: ${act.title} (${formatCurrency(act.amountOriginal, cur)} ≈ ${formatKRW(amountKRW)})`,
          refId,
          tripId: activeTrip.id,
        });
      } else if (act.type === 'add_packing') {
        const refId = addPackingItem({
          category: act.category,
          name: act.name,
          quantity: 1,
          essential: act.essential,
          packed: false,
        });
        applied.push({
          kind: 'packing',
          label: `준비물 추가: ${act.name}`,
          refId,
          tripId: activeTrip.id,
        });
      } else if (act.type === 'add_itinerary') {
        const refId = addItineraryItem(act.dayNumber, {
          time: act.time,
          title: act.title,
          location: act.location,
          category: act.category,
          estimatedKRW: act.estimatedKRW,
        });
        applied.push({
          kind: 'itinerary',
          label: `Day ${act.dayNumber} 일정 추가: ${act.time} ${act.title}`,
          refId,
          tripId: activeTrip.id,
          dayNumber: act.dayNumber,
        });
      } else if (act.type === 'add_prep') {
        const refId = addPrepItem({
          category: act.category,
          title: act.title,
          estimatedKRW: act.estimatedKRW,
          dealNote: act.dealNote,
          status: 'watching',
        });
        applied.push({
          kind: 'prep',
          label: `준비 항목 추가: ${act.title}`,
          refId,
          tripId: activeTrip.id,
        });
      } else if (act.type === 'remember') {
        const refId = addTravelMemory(act.fact);
        applied.push({
          kind: 'memory',
          label: `취향 기억: ${act.fact}`,
          refId,
        });
      }
    }
    return applied;
  };

  const handleUndoAction = (msg: ChatMessage, actionIdx: number) => {
    const act = msg.actions?.[actionIdx];
    if (!act || act.undone || !act.refId) return;

    if (act.kind === 'expense') deleteExpense(act.refId);
    else if (act.kind === 'packing') deletePackingItem(act.refId);
    else if (act.kind === 'itinerary' && act.dayNumber) {
      deleteItineraryItem(act.dayNumber, act.refId);
    } else if (act.kind === 'prep') deletePrepItem(act.refId);
    else if (act.kind === 'memory') deleteTravelMemory(act.refId);

    const nextActions = (msg.actions ?? []).map((a, i) =>
      i === actionIdx ? { ...a, undone: true } : a
    );
    updateChatMessage(msg.id, { actions: nextActions });
  };

  const handleSend = async (presetText?: string) => {
    const text = (presetText ?? input).trim();
    if ((!text && !attachedUri) || sending) return;
    if (autoSpeak) unlockWebSpeech();

    const imageToSend = attachedUri;
    const priorMessages = state.chatMessages;
    setInput('');
    setAttachedUri(undefined);
    setSending(true);

    const userMsg: ChatMessage = {
      id: createId('msg'),
      role: 'user',
      content: text || '(사진 전송)',
      personaId: activePersona.id,
      createdAt: new Date().toISOString(),
      hasImage: Boolean(imageToSend),
    };
    addChatMessage(userMsg);

    const assistantId = createId('msg');
    addChatMessage({
      id: assistantId,
      role: 'assistant',
      content: '',
      personaId: activePersona.id,
      createdAt: new Date().toISOString(),
    });

    try {
      const reply = await sendTravelChatWithAI({
        config: aiConfig,
        state,
        persona: activePersona,
        priorMessages,
        personaNameById: (id) => personaById(id)?.name,
        userMessage: text,
        imageUri: imageToSend,
        onDelta: (partial) => {
          updateChatMessage(assistantId, { content: partial });
        },
      });

      const applied = executeActions(reply.actions);
      updateChatMessage(assistantId, {
        content: reply.text,
        isDemo: reply.isDemo,
        actions: applied.length > 0 ? applied : undefined,
        suggestions: reply.suggestions.length > 0 ? reply.suggestions : undefined,
      });

      if (autoSpeak) {
        speakAsPersona(reply.text, activePersona);
      }
    } catch (err) {
      updateChatMessage(assistantId, {
        content: `⚠️ ${err instanceof Error ? err.message : '응답 생성에 실패했습니다.'}`,
        isError: true,
      });
    } finally {
      setSending(false);
    }
  };

  const handlePickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('권한 필요', '사진을 첨부하려면 앨범 접근을 허용해주세요.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({ quality: 0.7 });
    if (!res.canceled && res.assets?.[0]?.uri) {
      setAttachedUri(res.assets[0].uri);
    }
  };

  const handleToggleVoice = () => {
    setVoiceError(null);
    if (listening) {
      stopListenRef.current?.();
      setListening(false);
      return;
    }
    setListening(true);
    stopListenRef.current = startListening({
      onText: (t) => setInput(t),
      onEnd: (err) => {
        setListening(false);
        if (err && err !== 'aborted') {
          setVoiceError(describeSpeechInputError(err));
        }
      },
    });
  };

  const lastMessage = state.chatMessages[state.chatMessages.length - 1];
  const quickSuggestions =
    lastMessage?.role === 'assistant' && lastMessage.suggestions?.length
      ? lastMessage.suggestions
      : [];

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={76}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <StoryRing size={36} active>
            <PersonaAvatar persona={activePersona} size={34} />
          </StoryRing>
          <View>
            <Text style={styles.headerName}>{activePersona.name}</Text>
            <Text style={styles.headerSub} numberOfLines={1}>
              {activeTrip.title} · {aiConfig.demoMode ? '체험 모드' : aiConfig.provider.toUpperCase()}
            </Text>
          </View>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => {
              const next = !autoSpeak;
              setAutoSpeak(next);
              if (!next) stopSpeaking();
            }}
            hitSlop={8}
            style={styles.iconBtn}
          >
            <Icon
              name={autoSpeak ? 'volume' : 'volumeOff'}
              size={18}
              color={autoSpeak ? colors.primary : colors.textMuted}
            />
          </Pressable>
          <Pressable onPress={clearChat} hitSlop={8} style={styles.iconBtn}>
            <Icon name="refresh" size={17} color={colors.textMuted} />
          </Pressable>
        </View>
      </View>

      {/* Messages */}
      <ScrollView
        ref={scrollRef}
        style={styles.messages}
        contentContainerStyle={styles.messagesContent}
        showsVerticalScrollIndicator={false}
      >
        {state.chatMessages.map((msg) => {
          const isUser = msg.role === 'user';
          const sender = personaById(msg.personaId) ?? activePersona;

          return (
            <View
              key={msg.id}
              style={[styles.msgRow, isUser ? styles.msgRowUser : styles.msgRowBot]}
            >
              {!isUser ? <PersonaAvatar persona={sender} size={28} /> : null}
              <View style={[styles.bubbleWrap, isUser && { alignItems: 'flex-end' }]}>
                <View
                  style={[
                    styles.bubble,
                    isUser ? styles.bubbleUser : styles.bubbleBot,
                    msg.isError && styles.bubbleError,
                  ]}
                >
                  {msg.content ? (
                    <Text style={[styles.msgText, isUser && { color: colors.white }]}>
                      {msg.content}
                    </Text>
                  ) : (
                    <ActivityIndicator size="small" color={colors.textSecondary} />
                  )}
                </View>

                {msg.actions && msg.actions.length > 0 ? (
                  <View style={styles.actionChips}>
                    {msg.actions.map((act, idx) => (
                      <View key={idx} style={styles.actionChip}>
                        <Text
                          style={[
                            styles.actionChipText,
                            act.undone && {
                              textDecorationLine: 'line-through',
                              color: colors.textMuted,
                            },
                          ]}
                        >
                          ✓ {act.label}
                        </Text>
                        {!act.undone && act.refId ? (
                          <Pressable onPress={() => handleUndoAction(msg, idx)} hitSlop={6}>
                            <Text style={styles.undoText}>되돌리기</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            </View>
          );
        })}

        {quickSuggestions.length > 0 && !sending ? (
          <View style={styles.suggestionsWrap}>
            {quickSuggestions.map((s) => (
              <Pressable key={s} onPress={() => handleSend(s)} style={styles.suggestionPill}>
                <Text style={styles.suggestionText}>{s}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <View style={{ paddingHorizontal: spacing.sm }}>
          <ExternalAIHandoffBar
            taskTitle={`${activeTrip.title} 여행 상담`}
            taskInstruction="내 여행 스타일과 현재 진행 중인 여행 정보를 바탕으로 다음 단계 추천과 꿀팁을 알려줘."
          />
        </View>
      </ScrollView>

      {/* Composer */}
      <View style={styles.composerWrap}>
        {voiceError ? <Text style={styles.voiceErr}>{voiceError}</Text> : null}
        {attachedUri ? (
          <View style={styles.attachPreview}>
            <Image source={{ uri: attachedUri }} style={styles.attachThumb} />
            <Text style={styles.attachLabel}>영수증/사진 첨부됨</Text>
            <Pressable onPress={() => setAttachedUri(undefined)} hitSlop={8}>
              <Icon name="close" size={16} color={colors.textMuted} />
            </Pressable>
          </View>
        ) : null}
        <View style={styles.composerRow}>
          <Pressable onPress={handlePickPhoto} style={styles.composeIconBtn} hitSlop={6}>
            <Icon name="image" size={20} color={colors.textSecondary} />
          </Pressable>
          {isSpeechInputSupported() ? (
            <Pressable onPress={handleToggleVoice} style={styles.composeIconBtn} hitSlop={6}>
              <Icon
                name={listening ? 'stop' : 'mic'}
                size={19}
                color={listening ? colors.danger : colors.textSecondary}
              />
            </Pressable>
          ) : null}
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="지출 기록, 일정 추가, 특가/맛집 질문..."
            placeholderTextColor={colors.textMuted}
            onSubmitEditing={() => handleSend()}
            returnKeyType="send"
            style={styles.composerInput}
          />
          <Pressable
            onPress={() => handleSend()}
            disabled={sending || (!input.trim() && !attachedUri)}
            style={[
              styles.sendBtn,
              (sending || (!input.trim() && !attachedUri)) && { opacity: 0.4 },
            ]}
          >
            <Icon name="send" size={16} color={colors.white} />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceBorder,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  headerName: { color: colors.white, fontSize: 15, fontWeight: '700' },
  headerSub: { color: colors.textMuted, fontSize: 11, marginTop: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBtn: { padding: 4 },
  messages: { flex: 1 },
  messagesContent: { padding: spacing.md, gap: 12, paddingBottom: 24 },
  msgRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
  msgRowUser: { justifyContent: 'flex-end' },
  msgRowBot: { justifyContent: 'flex-start' },
  bubbleWrap: { maxWidth: '82%', gap: 6 },
  bubble: {
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  bubbleUser: {
    backgroundColor: colors.primary,
    borderBottomRightRadius: 4,
  },
  bubbleBot: {
    backgroundColor: colors.surfaceElevated,
    borderBottomLeftRadius: 4,
  },
  bubbleError: {
    backgroundColor: colors.dangerSoft,
  },
  msgText: { color: colors.text, fontSize: 14, lineHeight: 20 },
  actionChips: { gap: 4 },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: colors.successSoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.sm,
  },
  actionChipText: { color: colors.success, fontSize: 11, fontWeight: '600', flexShrink: 1 },
  undoText: { color: colors.textSecondary, fontSize: 11, fontWeight: '700' },
  suggestionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
    paddingLeft: 36,
  },
  suggestionPill: {
    backgroundColor: colors.surfaceSheet,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radii.full,
  },
  suggestionText: { color: colors.primary, fontSize: 12, fontWeight: '600' },
  composerWrap: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.surfaceBorder,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    backgroundColor: colors.bg,
    gap: 6,
  },
  voiceErr: { color: colors.warning, fontSize: 11 },
  attachPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surfaceSheet,
    padding: 6,
    borderRadius: radii.sm,
  },
  attachThumb: { width: 34, height: 34, borderRadius: 6 },
  attachLabel: { flex: 1, color: colors.textSecondary, fontSize: 12 },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  composeIconBtn: { padding: 4 },
  composerInput: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.full,
    paddingHorizontal: 14,
    paddingVertical: 9,
    color: colors.text,
    fontSize: 14,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
