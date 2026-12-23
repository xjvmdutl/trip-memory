import React, { useMemo, useState } from 'react';
import {
  Alert,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';
import { useApp } from '../store/AppContext';
import {
  Button,
  Card,
  PersonaAvatar,
  SectionHeader,
  Toggle,
} from '../components/ui/Primitives';
import { Icon, StoryRing } from '../components/ui/Icons';
import {
  AIProviderId,
  BudgetTier,
  TravelInterest,
  TravelPace,
  TravelPersona,
} from '../types';
import { DEFAULT_MODELS } from '../services/storage/secureStorage';
import { testAIConnection } from '../services/ai/client';
import { createId } from '../utils/date';
import {
  BUDGET_TIER_LABELS,
  INTEREST_LABELS,
  PACE_LABELS,
} from '../utils/tripDefaults';

const PROVIDERS: Array<{ id: AIProviderId; label: string; badge: string }> = [
  { id: 'gemini', label: 'Google Gemini', badge: '무료 · 영수증 인식' },
  { id: 'openai', label: 'OpenAI', badge: 'GPT-6' },
  { id: 'anthropic', label: 'Anthropic', badge: 'Claude' },
  { id: 'custom', label: '커스텀 (BYOA)', badge: 'OpenRouter · Ollama' },
];

const MODEL_OPTIONS: Record<
  AIProviderId,
  Array<{ id: string; label: string; desc: string }>
> = {
  gemini: [
    { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', desc: '추천 · 무료/빠름 · 사진 OK' },
    { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', desc: '무료 · 더 똑똑한 일정 설계' },
    { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash', desc: '무료 · 안정 모델' },
  ],
  openai: [
    { id: 'gpt-6-luna', label: 'GPT-6 Luna', desc: '추천 · 유료 · 사진 OK' },
    { id: 'gpt-6.1-terra', label: 'GPT-6.1 Terra', desc: '유료 · 균형형' },
    { id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol', desc: '유료 · 고정밀 비전' },
  ],
  anthropic: [
    { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', desc: '추천 · 자연스러운 한국어' },
    { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', desc: '유료 · 최고 정밀 설계' },
    { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', desc: '유료 · 빠르고 저렴' },
  ],
  custom: [
    { id: 'google/gemini-3.5-flash-lite', label: 'OpenRouter · Gemini 3.5 Flash-Lite', desc: '통합 키 추천' },
    { id: 'openai/gpt-6-luna', label: 'OpenRouter · GPT-6 Luna', desc: '통합 키 가성비' },
    { id: 'anthropic/claude-sonnet-5.5', label: 'OpenRouter · Claude Sonnet 5.5', desc: '통합 키 고품질' },
    { id: 'llama3.2-vision', label: 'Ollama · Llama 3.2 Vision', desc: '무료 로컬 AI' },
  ],
};

const CUSTOM_PRESETS = [
  {
    name: 'OpenRouter',
    url: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'google/gemini-3.5-flash-lite',
  },
  {
    name: '로컬 Ollama',
    url: 'http://localhost:11434/v1/chat/completions',
    model: 'llama3.2-vision',
  },
];

const ALL_INTERESTS: TravelInterest[] = [
  'food',
  'cafe',
  'nature',
  'culture',
  'shopping',
  'photo',
  'nightlife',
  'activity',
];

export const SettingsScreen: React.FC = () => {
  const {
    state,
    aiConfig,
    activePersona,
    allPersonas,
    updateAIConfig,
    updateProfile,
    selectPersona,
    upsertCustomPersona,
    deleteCustomPersona,
    deleteTravelMemory,
    exportBackup,
    importBackup,
    resetAllData,
  } = useApp();

  const [showGuide, setShowGuide] = useState(!aiConfig.apiKey);
  const [showAdvancedAI, setShowAdvancedAI] = useState(aiConfig.provider !== 'gemini');
  const [showApiKey, setShowApiKey] = useState(false);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [customModelMode, setCustomModelMode] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const [showPersonaForm, setShowPersonaForm] = useState(false);
  const [pName, setPName] = useState('');
  const [pTitle, setPTitle] = useState('');
  const [pEmoji, setPEmoji] = useState('✈️');
  const [pCatchphrase, setPCatchphrase] = useState('');
  const [pPrompt, setPPrompt] = useState('');

  const [backupText, setBackupText] = useState('');
  const [backupMsg, setBackupMsg] = useState<string | null>(null);

  const currentModelOption = useMemo(
    () => MODEL_OPTIONS[aiConfig.provider].find((m) => m.id === aiConfig.model),
    [aiConfig.provider, aiConfig.model]
  );

  const handleSelectProvider = async (provider: AIProviderId) => {
    setCustomModelMode(false);
    await updateAIConfig({
      provider,
      model: DEFAULT_MODELS[provider],
    });
    setTestResult(null);
  };

  const handleSaveKey = async (rawKey: string) => {
    const cleaned = rawKey
      .replace(/^Bearer\s+/i, '')
      .replace(/[^\x21-\x7E]/g, '')
      .replace(/["'`]/g, '');

    let nextProvider = aiConfig.provider;
    let nextModel = aiConfig.model;
    let nextCustomUrl = aiConfig.customBaseUrl;

    if (cleaned.startsWith('AIza')) {
      nextProvider = 'gemini';
      if (aiConfig.provider !== 'gemini') nextModel = DEFAULT_MODELS.gemini;
    } else if (cleaned.startsWith('sk-ant-')) {
      nextProvider = 'anthropic';
      if (aiConfig.provider !== 'anthropic') nextModel = DEFAULT_MODELS.anthropic;
    } else if (cleaned.startsWith('sk-or-')) {
      nextProvider = 'custom';
      nextCustomUrl = 'https://openrouter.ai/api/v1/chat/completions';
      if (aiConfig.provider !== 'custom') nextModel = 'google/gemini-3.5-flash-lite';
    } else if (cleaned.startsWith('sk-')) {
      nextProvider = 'openai';
      if (aiConfig.provider !== 'openai') nextModel = DEFAULT_MODELS.openai;
    }

    await updateAIConfig({
      apiKey: cleaned,
      provider: nextProvider,
      model: nextModel,
      customBaseUrl: nextCustomUrl,
      demoMode: cleaned ? false : aiConfig.demoMode,
    });
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testAIConnection(aiConfig, activePersona);
      setTestResult({
        ok: res.ok,
        msg: res.ok ? `${res.providerLabel} 연결 성공 · "${res.message}"` : res.message,
      });
      if (res.ok && aiConfig.demoMode) {
        await updateAIConfig({ demoMode: false });
      }
    } finally {
      setTesting(false);
    }
  };

  const toggleInterest = (interest: TravelInterest) => {
    const has = state.profile.interests.includes(interest);
    const next = has
      ? state.profile.interests.filter((i) => i !== interest)
      : [...state.profile.interests, interest];
    updateProfile({ interests: next });
  };

  const handleCreateCustomPersona = () => {
    if (!pName.trim() || !pPrompt.trim()) {
      Alert.alert('입력 필요', '캐릭터 이름과 말투/지시문을 입력해주세요.');
      return;
    }
    const persona: TravelPersona = {
      id: createId('persona'),
      name: pName.trim(),
      title: pTitle.trim() || '커스텀 여행 메이트',
      emoji: pEmoji.trim() || '✈️',
      accentColor: colors.primary,
      tagline: pCatchphrase.trim() || '나만의 맞춤형 여행 파트너',
      toneDescription: '커스텀 캐릭터',
      catchphrase: pCatchphrase.trim() || `${pName.trim()} 출발합니다!`,
      systemPrompt: pPrompt.trim(),
      isCustom: true,
    };
    upsertCustomPersona(persona);
    setPName('');
    setPTitle('');
    setPEmoji('✈️');
    setPCatchphrase('');
    setPPrompt('');
    setShowPersonaForm(false);
  };

  const handleExportBackup = async () => {
    const json = exportBackup();
    setBackupText(json);
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(json);
        setBackupMsg('백업 JSON을 클립보드에 복사했어요.');
        return;
      } catch {
        // fall through
      }
    }
    if (Platform.OS !== 'web') {
      try {
        await Share.share({ message: json, title: 'TripMemory 로컬 백업' });
        setBackupMsg('백업 데이터를 내보냈어요.');
        return;
      } catch {
        // fall through
      }
    }
    setBackupMsg('아래 칸에 백업 JSON이 생성됐어요.');
  };

  const handleImportBackup = () => {
    try {
      importBackup(backupText);
      setBackupMsg('백업 복원이 완료됐어요.');
    } catch (err) {
      setBackupMsg(err instanceof Error ? err.message : 'JSON 형식을 확인해주세요.');
    }
  };

  const handleConfirmReset = () => {
    if (Platform.OS === 'web') {
      resetAllData();
      setBackupMsg('모든 로컬 여행 기록이 초기화됐어요.');
      return;
    }
    Alert.alert('전체 초기화', '모든 여행 기록과 설정을 초기화할까요?', [
      { text: '취소', style: 'cancel' },
      { text: '삭제', style: 'destructive', onPress: resetAllData },
    ]);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Profile Header */}
      <View style={styles.profileHeader}>
        <View style={styles.profileTop}>
          <StoryRing size={66} active>
            <PersonaAvatar persona={activePersona} size={64} />
          </StoryRing>
          <View style={styles.profileStats}>
            <View style={styles.profileStat}>
              <Text style={styles.profileStatVal}>{state.trips.length}</Text>
              <Text style={styles.profileStatLbl}>여행</Text>
            </View>
            <View style={styles.profileStat}>
              <Text style={styles.profileStatVal}>{PACE_LABELS[state.profile.pace]}</Text>
              <Text style={styles.profileStatLbl}>페이스</Text>
            </View>
            <View style={styles.profileStat}>
              <Text style={styles.profileStatVal}>{state.travelMemories.length}</Text>
              <Text style={styles.profileStatLbl}>기억 취향</Text>
            </View>
          </View>
        </View>
        <Text style={styles.profileName}>{state.profile.nickname || '여행자'}</Text>
        <Text style={styles.profileBio}>
          {BUDGET_TIER_LABELS[state.profile.budgetTier]} · 담당 {activePersona.name}
        </Text>
      </View>

      {/* 1. AI Connection (BYOK / BYOA) */}
      <Card>
        <SectionHeader
          title="내 AI 연결 (BYOK / BYOA)"
          subtitle="API 키는 기기 안에만 안전하게 저장돼요 (서버 0원)"
          right={
            <Pressable onPress={() => setShowGuide((v) => !v)} hitSlop={6}>
              <Text style={styles.linkText}>
                {showGuide ? '가이드 닫기' : '무료 키 발급'}
              </Text>
            </Pressable>
          }
        />

        {showGuide ? (
          <View style={styles.guideBox}>
            <Text style={styles.guideTitle}>무료 Google AI 키 30초 연결</Text>
            <Text style={styles.guideStep}>1. Google AI Studio 열기 (카드 등록 불필요)</Text>
            <Text style={styles.guideStep}>2. 구글 로그인 후 Create API key 복사</Text>
            <Text style={styles.guideStep}>3. 아래 칸에 붙여넣고 연결 테스트</Text>
            <Button
              title="Google AI Studio 열기"
              variant="secondary"
              size="sm"
              onPress={() => Linking.openURL('https://aistudio.google.com/apikey')}
              style={{ marginTop: spacing.sm }}
            />
          </View>
        ) : null}

        <Text style={styles.label}>
          {aiConfig.provider === 'custom'
            ? '인증 토큰 (로컬 Ollama는 비워도 됨)'
            : `${aiConfig.provider.toUpperCase()} API 키`}
        </Text>
        <View style={styles.keyInputRow}>
          <TextInput
            value={aiConfig.apiKey}
            onChangeText={handleSaveKey}
            placeholder={
              aiConfig.provider === 'gemini'
                ? 'AIza... 키 붙여넣기'
                : aiConfig.provider === 'openai'
                  ? 'sk-...'
                  : aiConfig.provider === 'anthropic'
                    ? 'sk-ant-...'
                    : 'Bearer 토큰 (선택)'
            }
            placeholderTextColor={colors.textMuted}
            secureTextEntry={Platform.OS !== 'web' ? !showApiKey : false}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            textContentType="none"
            style={[
              styles.input,
              { flex: 1 },
              Platform.OS === 'web' && !showApiKey
                ? ({ WebkitTextSecurity: 'disc' } as object)
                : null,
            ]}
          />
          <Pressable onPress={() => setShowApiKey((v) => !v)} style={styles.inlineBtn}>
            <Text style={styles.inlineBtnText}>{showApiKey ? '숨김' : '보기'}</Text>
          </Pressable>
          {aiConfig.apiKey ? (
            <Pressable
              onPress={() => {
                updateAIConfig({ apiKey: '', demoMode: true });
                setTestResult(null);
              }}
              style={styles.inlineBtn}
            >
              <Text style={[styles.inlineBtnText, { color: colors.danger }]}>삭제</Text>
            </Pressable>
          ) : null}
        </View>

        {aiConfig.apiKey ? (
          <Text style={styles.keyOkText}>
            {aiConfig.provider.toUpperCase()} 키 연결됨 ({aiConfig.apiKey.slice(0, 6)}... ·{' '}
            {aiConfig.apiKey.length}자)
          </Text>
        ) : null}

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.switchTitle}>체험 모드</Text>
            <Text style={styles.switchSub}>API 키 없이 바로 써보기</Text>
          </View>
          <Toggle
            value={aiConfig.demoMode}
            onValueChange={(v) => updateAIConfig({ demoMode: v })}
          />
        </View>

        <Button
          title="AI 연결 테스트"
          loading={testing}
          onPress={handleTestConnection}
          style={{ marginTop: spacing.md }}
        />

        {testResult ? (
          <View style={styles.testBox}>
            <Text
              style={[
                styles.testText,
                { color: testResult.ok ? colors.success : colors.danger },
              ]}
            >
              {testResult.msg}
            </Text>
          </View>
        ) : null}

        <Pressable
          style={styles.advancedToggle}
          onPress={() => setShowAdvancedAI((v) => !v)}
        >
          <Text style={styles.advancedToggleText}>
            다른 AI · 모델 설정 ({currentModelOption?.label ?? aiConfig.model})
          </Text>
          <Icon
            name={showAdvancedAI ? 'chevronUp' : 'chevronDown'}
            size={16}
            color={colors.textMuted}
          />
        </Pressable>

        {showAdvancedAI ? (
          <View style={styles.advancedBox}>
            <Text style={styles.label}>AI 프로바이더</Text>
            <View style={styles.providerGrid}>
              {PROVIDERS.map((p) => {
                const active = aiConfig.provider === p.id;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => handleSelectProvider(p.id)}
                    style={[styles.providerBtn, active && styles.providerBtnActive]}
                  >
                    <Text style={[styles.providerName, active && { color: colors.black }]}>
                      {p.label}
                    </Text>
                    <Text style={[styles.providerBadge, active && { color: colors.surfaceMuted }]}>
                      {p.badge}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.label, { marginTop: spacing.md }]}>모델</Text>
            <Pressable onPress={() => setModelPickerOpen(true)} style={styles.selectBox}>
              <View style={{ flex: 1 }}>
                <Text style={styles.selectValue}>
                  {currentModelOption ? currentModelOption.label : aiConfig.model || '모델 선택'}
                </Text>
                <Text style={styles.selectSub}>
                  {currentModelOption ? currentModelOption.desc : '직접 입력된 모델'}
                </Text>
              </View>
              <Icon name="chevronRight" size={16} color={colors.textMuted} />
            </Pressable>

            {customModelMode ? (
              <TextInput
                value={aiConfig.model}
                onChangeText={(model) => updateAIConfig({ model })}
                placeholder={DEFAULT_MODELS[aiConfig.provider]}
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                style={[styles.input, { marginTop: spacing.sm }]}
              />
            ) : null}

            {aiConfig.provider === 'custom' ? (
              <>
                <Text style={[styles.label, { marginTop: spacing.md }]}>커스텀 엔드포인트 URL</Text>
                <View style={styles.presetRow}>
                  {CUSTOM_PRESETS.map((pr) => (
                    <Pressable
                      key={pr.name}
                      style={styles.smallChip}
                      onPress={() =>
                        updateAIConfig({
                          customBaseUrl: pr.url,
                          model: pr.model,
                        })
                      }
                    >
                      <Text style={styles.smallChipText}>{pr.name}</Text>
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  value={aiConfig.customBaseUrl}
                  onChangeText={(customBaseUrl) => updateAIConfig({ customBaseUrl })}
                  placeholder="https://my-agent.example.com/v1/chat/completions"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  style={styles.input}
                />
                <Text style={[styles.label, { marginTop: spacing.sm }]}>추가 헤더 JSON (선택)</Text>
                <TextInput
                  value={aiConfig.customHeadersJson}
                  onChangeText={(customHeadersJson) => updateAIConfig({ customHeadersJson })}
                  placeholder='{"X-Agent-Id": "travel-01"}'
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  style={styles.input}
                />
              </>
            ) : null}
          </View>
        ) : null}
      </Card>

      {/* 2. Travel Style Profile */}
      <Card>
        <SectionHeader
          title="내 여행 스타일"
          subtitle="여행 계획·특가 추천·준비물 생성에 자동 반영돼요"
        />

        <Text style={styles.label}>닉네임</Text>
        <TextInput
          value={state.profile.nickname}
          onChangeText={(nickname) => updateProfile({ nickname })}
          placeholder="여행자"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
        />

        <Text style={[styles.label, { marginTop: spacing.md }]}>일정 페이스</Text>
        <View style={styles.optionRow}>
          {(['relaxed', 'balanced', 'packed'] as TravelPace[]).map((p) => {
            const active = state.profile.pace === p;
            return (
              <Pressable
                key={p}
                onPress={() => updateProfile({ pace: p })}
                style={[styles.optionBtn, active && styles.optionBtnActive]}
              >
                <Text style={[styles.optionText, active && styles.optionTextActive]}>
                  {PACE_LABELS[p]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.label, { marginTop: spacing.md }]}>예산 성향</Text>
        <View style={styles.optionRow}>
          {(['budget', 'moderate', 'luxury'] as BudgetTier[]).map((b) => {
            const active = state.profile.budgetTier === b;
            return (
              <Pressable
                key={b}
                onPress={() => updateProfile({ budgetTier: b })}
                style={[styles.optionBtn, active && styles.optionBtnActive]}
              >
                <Text style={[styles.optionText, active && styles.optionTextActive]}>
                  {BUDGET_TIER_LABELS[b]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.label, { marginTop: spacing.md }]}>관심사 (복수 선택)</Text>
        <View style={styles.interestGrid}>
          {ALL_INTERESTS.map((interest) => {
            const active = state.profile.interests.includes(interest);
            return (
              <Pressable
                key={interest}
                onPress={() => toggleInterest(interest)}
                style={[styles.interestChip, active && styles.optionBtnActive]}
              >
                <Text style={[styles.optionText, active && styles.optionTextActive]}>
                  {INTEREST_LABELS[interest]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.label, { marginTop: spacing.md }]}>선호 숙소 스타일</Text>
        <TextInput
          value={state.profile.accommodationPref}
          onChangeText={(accommodationPref) => updateProfile({ accommodationPref })}
          placeholder="예: 역 도보 5분 이내, 조용하고 깨끗한 비즈니스 호텔"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
        />

        <Text style={[styles.label, { marginTop: spacing.md }]}>식이 · 기피 사항 · 특이 메모</Text>
        <TextInput
          value={state.profile.dietaryAndNotes}
          onChangeText={(dietaryAndNotes) => updateProfile({ dietaryAndNotes })}
          placeholder="예: 고수/해산물 기피, 새벽 비행기 싫어함, 커피 매일 마심"
          placeholderTextColor={colors.textMuted}
          multiline
          style={[styles.input, { minHeight: 58, textAlignVertical: 'top' }]}
        />
      </Card>

      {/* 3. Travel Personas */}
      <Card>
        <SectionHeader
          title="AI 여행 메이트 캐릭터"
          right={
            <Pressable onPress={() => setShowPersonaForm((v) => !v)} hitSlop={6}>
              <Text style={styles.linkText}>{showPersonaForm ? '취소' : '+ 만들기'}</Text>
            </Pressable>
          }
        />

        {showPersonaForm ? (
          <View style={styles.customPersonaBox}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                value={pEmoji}
                onChangeText={setPEmoji}
                placeholder="이모지"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, { width: 58, textAlign: 'center' }]}
              />
              <TextInput
                value={pName}
                onChangeText={setPName}
                placeholder="이름 (예: 도쿄 고수 수진)"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, { flex: 1 }]}
              />
            </View>
            <TextInput
              value={pTitle}
              onChangeText={setPTitle}
              placeholder="직함 (예: 일본 로컬 미식 가이드)"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />
            <TextInput
              value={pCatchphrase}
              onChangeText={setPCatchphrase}
              placeholder="대표 대사 한 줄"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />
            <TextInput
              value={pPrompt}
              onChangeText={setPPrompt}
              placeholder="말투와 성격 지시문"
              placeholderTextColor={colors.textMuted}
              multiline
              style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
            />
            <Button title="저장 & 적용" size="sm" onPress={handleCreateCustomPersona} />
          </View>
        ) : null}

        <View>
          {allPersonas.map((p, idx) => {
            const selected = p.id === activePersona.id;
            return (
              <Pressable
                key={p.id}
                onPress={() => selectPersona(p.id)}
                style={[styles.personaRow, idx > 0 && styles.personaRowBorder]}
              >
                <StoryRing size={40} active={selected}>
                  <PersonaAvatar persona={p} size={38} />
                </StoryRing>
                <View style={{ flex: 1 }}>
                  <Text style={styles.personaRowName}>{p.name}</Text>
                  <Text style={styles.personaRowDesc} numberOfLines={1}>
                    {p.title} · {p.tagline}
                  </Text>
                </View>
                {p.isCustom ? (
                  <Pressable onPress={() => deleteCustomPersona(p.id)} hitSlop={8}>
                    <Icon name="trash" size={16} color={colors.danger} />
                  </Pressable>
                ) : selected ? (
                  <Icon name="check" size={18} color={colors.primary} strokeWidth={2.4} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </Card>

      {/* 4. Learned Travel Memories */}
      {state.travelMemories.length > 0 ? (
        <Card>
          <SectionHeader
            title="AI가 기억 중인 내 취향"
            subtitle="대화에서 자동으로 기억한 여행 정보"
          />
          <View style={{ gap: 6 }}>
            {state.travelMemories.map((m) => (
              <View key={m.id} style={styles.memRow}>
                <Text style={styles.memText}>• {m.fact}</Text>
                <Pressable onPress={() => deleteTravelMemory(m.id)} hitSlop={8}>
                  <Icon name="trash" size={14} color={colors.textMuted} />
                </Pressable>
              </View>
            ))}
          </View>
        </Card>
      ) : null}

      {/* 5. Local Backup */}
      <Card style={{ borderBottomWidth: 0 }}>
        <SectionHeader title="데이터 관리" subtitle="서버 없이 로컬 JSON 백업 · 복원" />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button
            title="JSON 백업"
            variant="secondary"
            size="sm"
            onPress={handleExportBackup}
            style={{ flex: 1 }}
          />
          <Button
            title="백업 복원"
            variant="secondary"
            size="sm"
            onPress={handleImportBackup}
            style={{ flex: 1 }}
          />
        </View>
        <TextInput
          value={backupText}
          onChangeText={setBackupText}
          placeholder="백업 JSON이 표시되거나, 복원할 JSON을 붙여넣으세요"
          placeholderTextColor={colors.textMuted}
          multiline
          style={[styles.input, { minHeight: 72, marginTop: 8, textAlignVertical: 'top' }]}
        />
        {backupMsg ? <Text style={styles.backupMsg}>{backupMsg}</Text> : null}
        <Button
          title="모든 로컬 데이터 초기화"
          variant="danger"
          size="sm"
          onPress={handleConfirmReset}
          style={{ marginTop: 12 }}
        />
      </Card>

      {/* Model Picker Modal */}
      <Modal
        visible={modelPickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setModelPickerOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>모델 선택</Text>
              <Pressable onPress={() => setModelPickerOpen(false)} hitSlop={8}>
                <Icon name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            <View style={{ gap: 8 }}>
              {MODEL_OPTIONS[aiConfig.provider].map((opt) => {
                const selected = aiConfig.model === opt.id && !customModelMode;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => {
                      setCustomModelMode(false);
                      updateAIConfig({ model: opt.id });
                      setModelPickerOpen(false);
                    }}
                    style={[styles.modelOpt, selected && styles.modelOptActive]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.modelOptTitle}>{opt.label}</Text>
                      <Text style={styles.modelOptDesc}>{opt.desc}</Text>
                    </View>
                    {selected ? <Icon name="check" size={18} color={colors.primary} /> : null}
                  </Pressable>
                );
              })}
              <Pressable
                onPress={() => {
                  setCustomModelMode(true);
                  setModelPickerOpen(false);
                }}
                style={styles.modelOpt}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.modelOptTitle}>직접 입력...</Text>
                  <Text style={styles.modelOptDesc}>원하는 모델 ID 직접 지정</Text>
                </View>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { paddingBottom: 40 },
  profileHeader: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceBorder,
  },
  profileTop: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  profileStats: { flex: 1, flexDirection: 'row', justifyContent: 'space-around' },
  profileStat: { alignItems: 'center' },
  profileStatVal: { color: colors.white, fontSize: 15, fontWeight: '700' },
  profileStatLbl: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  profileName: { color: colors.white, fontSize: 16, fontWeight: '700', marginTop: 12 },
  profileBio: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  linkText: { color: colors.primary, fontSize: 13, fontWeight: '600' },
  guideBox: {
    backgroundColor: colors.surfaceSheet,
    borderRadius: radii.md,
    padding: 12,
    marginBottom: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
    gap: 4,
  },
  guideTitle: { color: colors.white, fontSize: 13, fontWeight: '700', marginBottom: 4 },
  guideStep: { color: colors.textSecondary, fontSize: 12, lineHeight: 18 },
  label: { color: colors.textSecondary, fontSize: 12, fontWeight: '600', marginBottom: 6 },
  keyInputRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  input: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 13,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
  },
  inlineBtn: {
    paddingHorizontal: 10,
    paddingVertical: 10,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.sm,
  },
  inlineBtnText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  keyOkText: { color: colors.success, fontSize: 12, marginTop: 6 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
    gap: 10,
  },
  switchTitle: { color: colors.text, fontSize: 14, fontWeight: '600' },
  switchSub: { color: colors.textMuted, fontSize: 12 },
  testBox: {
    marginTop: 10,
    backgroundColor: colors.surfaceSheet,
    padding: 10,
    borderRadius: radii.sm,
  },
  testText: { fontSize: 12, lineHeight: 18 },
  advancedToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingVertical: 8,
  },
  advancedToggleText: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
  advancedBox: { marginTop: 8 },
  providerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  providerBtn: {
    width: '48%',
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.sm,
    padding: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
  },
  providerBtnActive: { backgroundColor: colors.white, borderColor: colors.white },
  providerName: { color: colors.text, fontSize: 13, fontWeight: '700' },
  providerBadge: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.sm,
    padding: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
  },
  selectValue: { color: colors.text, fontSize: 13, fontWeight: '600' },
  selectSub: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  presetRow: { flexDirection: 'row', gap: 6, marginBottom: 8 },
  smallChip: {
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.full,
  },
  smallChipText: { color: colors.text, fontSize: 11, fontWeight: '600' },
  optionRow: { flexDirection: 'row', gap: 8 },
  optionBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
  },
  optionBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  optionText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  optionTextActive: { color: colors.white, fontWeight: '700' },
  interestGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  interestChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
  },
  customPersonaBox: {
    gap: 8,
    backgroundColor: colors.surfaceSheet,
    borderRadius: radii.md,
    padding: 12,
    marginBottom: spacing.md,
  },
  personaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  personaRowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.surfaceBorder,
  },
  personaRowName: { color: colors.white, fontSize: 14, fontWeight: '700' },
  personaRowDesc: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  memRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceSheet,
    padding: 10,
    borderRadius: radii.sm,
    gap: 8,
  },
  memText: { color: colors.text, fontSize: 13, flex: 1 },
  backupMsg: { color: colors.primary, fontSize: 12, marginTop: 8 },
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
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  modalTitle: { color: colors.white, fontSize: 16, fontWeight: '700' },
  modelOpt: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceElevated,
  },
  modelOptActive: {
    borderWidth: 1,
    borderColor: colors.primary,
  },
  modelOptTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  modelOptDesc: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
});
