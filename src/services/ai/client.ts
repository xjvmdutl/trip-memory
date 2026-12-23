import {
  AIProviderConfig,
  AreaRecommendation,
  ChatMessage,
  DealBriefing,
  DestinationRecommendation,
  DestinationVibe,
  ExpenseCategory,
  ItineraryCategory,
  ItineraryDay,
  ItineraryItem,
  PackingCategory,
  PackingItem,
  PrepCategory,
  PrepItem,
  TravelMemoryState,
  TravelPersona,
  Trip,
  WrapUpReport,
} from '../../types';
import { createId, getTripDates, getTripNightsAndDays } from '../../utils/date';
import { extractJsonObject } from '../../utils/jsonParser';
import { computeBudgetSummary, formatKRW } from '../../utils/currency';
import { computeSettlement } from '../../utils/settlement';
import {
  buildChatHistory,
  buildTravelActionInstructions,
  ParsedTravelReply,
  parseTravelReply,
  visibleStreamText,
} from '../../utils/travelChat';
import { buildTravelMemoryContext } from '../../utils/travelMemoryBuilder';
import { readUriAsBase64 } from '../media/imageUtils';
import {
  buildDemoChatReply,
  buildDemoDestinationRecommendations,
  buildDemoItinerary,
  buildDemoPackingSuggestions,
  buildDemoPhotoDiaryCaption,
  buildDemoPlanBForDay,
  buildDemoPrepBriefing,
  buildDemoReceiptParse,
  buildDemoWrapUpReport,
} from './demoFallback';
import { callAnthropic } from './providers/anthropic';
import { callCustomAgent } from './providers/customAgent';
import { callGemini } from './providers/gemini';
import { callOpenAI } from './providers/openai';
import { AICompletionRequest, AICompletionResponse, MediaAttachment } from './types';

export function isAIConfigured(config: AIProviderConfig): boolean {
  if (config.provider === 'custom') {
    return Boolean(config.customBaseUrl.trim());
  }
  return Boolean(config.apiKey.trim());
}

export async function runAICompletion(
  config: AIProviderConfig,
  req: AICompletionRequest
): Promise<AICompletionResponse> {
  switch (config.provider) {
    case 'gemini':
      return callGemini(config, req);
    case 'openai':
      return callOpenAI(config, req);
    case 'anthropic':
      return callAnthropic(config, req);
    case 'custom':
      return callCustomAgent(config, req);
    default:
      throw new Error(`지원하지 않는 프로바이더입니다: ${String(config.provider)}`);
  }
}

export async function testAIConnection(
  config: AIProviderConfig,
  persona: TravelPersona
): Promise<{ ok: boolean; message: string; providerLabel?: string }> {
  try {
    const res = await runAICompletion(config, {
      systemPrompt: persona.systemPrompt,
      userPrompt: '연결 테스트입니다. 여행 메이트 캐릭터 말투로 짧게 한 문장 인사해주세요.',
      temperature: 0.7,
      maxTokens: 120,
    });
    return {
      ok: true,
      message: res.text,
      providerLabel: res.providerLabel,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : '알 수 없는 연결 오류',
    };
  }
}

/** Stage 1a: 여행 준비 — 내 스타일·기간·예산 기반 여행지 추천 */
export async function recommendDestinationsWithAI(params: {
  config: AIProviderConfig;
  state: TravelMemoryState;
  persona: TravelPersona;
  days: number;
  budgetKRW: number;
  vibe: DestinationVibe;
}): Promise<{ recommendations: DestinationRecommendation[]; isDemo: boolean }> {
  if (params.config.demoMode || !isAIConfigured(params.config)) {
    return {
      recommendations: buildDemoDestinationRecommendations({
        days: params.days,
        budgetKRW: params.budgetKRW,
        vibe: params.vibe,
      }),
      isDemo: true,
    };
  }

  const vibeLabel: Record<DestinationVibe, string> = {
    relax: '휴양 · 힐링',
    food_city: '맛집 · 도시 감성',
    nature: '자연 · 풍경',
    budget_deal: '가성비 · 특가 위주',
  };
  const month = new Date().getMonth() + 1;
  const memory = buildTravelMemoryContext(params.state);

  const systemPrompt = `${params.persona.systemPrompt}

${memory}

사용자의 여행 스타일, 일정 길이, 1인 예산, 원하는 분위기, 현재 계절(${month}월)을 고려해 한국 출발 기준 현실적인 여행지 3곳을 추천하세요.
반드시 아래 JSON 형식으로만 응답하세요:
{
  "recommendations": [
    {
      "destination": "도시/지역명 (예: 후쿠오카)",
      "country": "국가명 (예: 일본)",
      "currency": "통화코드 (KRW|JPY|USD|EUR|TWD|THB|VND|SGD|GBP)",
      "recommendedNights": 숙박일수숫자,
      "estimatedTotalKRW": 1인총예상비용원화숫자,
      "flightEstimateKRW": 왕복항공예상원화숫자,
      "stayEstimateKRW": 전체숙박예상원화숫자,
      "dealHighlight": "짧은 특가/시즌 포인트 (예: 화·수 LCC 20만원대)",
      "reason": "사용자 스타일에 맞는 추천 이유 1~2문장",
      "bestFor": "키워드 요약 (예: 미식 · 온천 · 가성비)"
    }
  ]
}`;

  const userPrompt = `기간: ${params.days}일 (${Math.max(1, params.days - 1)}박 ${params.days}일)
1인 예산: 약 ${formatKRW(params.budgetKRW)}
원하는 분위기: ${vibeLabel[params.vibe]}
지금 시기(${month}월) 기준으로 가기 좋은 여행지 3곳을 비용·특가 포인트와 함께 추천해주세요.`;

  const res = await runAICompletion(params.config, {
    systemPrompt,
    userPrompt,
    expectJson: true,
    maxTokens: 1200,
    temperature: 0.7,
  });

  const parsed = extractJsonObject<{
    recommendations?: Array<Partial<DestinationRecommendation>>;
  }>(res.text);

  if (!parsed || !Array.isArray(parsed.recommendations) || parsed.recommendations.length === 0) {
    return {
      recommendations: buildDemoDestinationRecommendations({
        days: params.days,
        budgetKRW: params.budgetKRW,
        vibe: params.vibe,
      }),
      isDemo: false,
    };
  }

  const recommendations: DestinationRecommendation[] = parsed.recommendations
    .filter((r) => r?.destination)
    .slice(0, 3)
    .map((r, idx) => ({
      id: createId(`dest_${idx}`),
      destination: String(r.destination).trim(),
      country: String(r.country || '해외').trim(),
      currency: String(r.currency || 'KRW').trim().toUpperCase().slice(0, 6),
      recommendedNights: Math.max(1, Math.round(Number(r.recommendedNights) || Math.max(1, params.days - 1))),
      estimatedTotalKRW: Math.max(0, Math.round(Number(r.estimatedTotalKRW) || params.budgetKRW)),
      flightEstimateKRW: Math.max(0, Math.round(Number(r.flightEstimateKRW) || 0)),
      stayEstimateKRW: Math.max(0, Math.round(Number(r.stayEstimateKRW) || 0)),
      dealHighlight: String(r.dealHighlight || '특가 비교 추천').trim(),
      reason: String(r.reason || '내 여행 스타일과 잘 맞는 여행지예요.').trim(),
      bestFor: String(r.bestFor || vibeLabel[params.vibe]).trim(),
    }));

  return { recommendations, isDemo: false };
}

/** Stage 1: 여행 준비 — 지역·항공·숙소 시세 & 특가 타이밍 브리핑 + 추천 준비 항목 */
export async function analyzePrepDealsWithAI(params: {
  config: AIProviderConfig;
  state: TravelMemoryState;
  trip: Trip;
  persona: TravelPersona;
  focusNote?: string;
}): Promise<{ briefing: DealBriefing; suggestedPrepItems: PrepItem[]; isDemo: boolean }> {
  if (params.config.demoMode || !isAIConfigured(params.config)) {
    const demo = buildDemoPrepBriefing({ trip: params.trip, persona: params.persona });
    return { ...demo, isDemo: true };
  }

  const dur = getTripNightsAndDays(params.trip.startDate, params.trip.endDate);
  const memory = buildTravelMemoryContext(params.state);

  const systemPrompt = `${params.persona.systemPrompt}

${memory}

당신은 여행 준비 단계에서 항공권·숙소·현지 교통/패스·eSIM 등의 현실적인 시세 범위와 특가 잡는 타이밍, 절약 꿀팁을 알려주는 전문가입니다.
반드시 아래 JSON 형식으로만 응답하세요:
{
  "summary": "캐릭터 말투로 이 여행지의 전체 예상 비용 및 특가 핵심 요약 2~3문장",
  "flightRange": "항공권 왕복 예상 시세 및 특가 구간 (예: 왕복 28~42만원 / 특가 25만원대)",
  "stayRange": "숙소 1박 및 전체 숙박 예상 시세",
  "dailyFoodBudget": "1일 1인 식비·카페 예상 금액",
  "recommendedAreas": [
    {
      "name": "추천 숙소 권역/동네명 (예: 시부야 · 에비스)",
      "vibe": "분위기 한 줄",
      "avgNightKRW": "1박 평균 시세 (예: 15~20만원)",
      "pros": "장점 한 줄",
      "cons": "주의할 점 한 줄"
    }
  ],
  "bestTimingTips": ["특가/예약 타이밍 팁 1", "팁 2", "팁 3"],
  "moneySavingTips": ["환전/패스/면세 등 비용 절약 팁 1", "팁 2", "팁 3"],
  "suggestedPrepItems": [
    {
      "category": "flight" | "stay" | "pass" | "sim" | "insurance" | "etc",
      "title": "추천 준비 항목명",
      "provider": "추천 플랫폼 또는 항공사/패스명",
      "estimatedKRW": 일반예상원화숫자,
      "dealPriceKRW": 특가목표원화숫자,
      "isHotDeal": true,
      "dealNote": "특가 조건이나 예약 팁 1줄"
    }
  ]
}`;

  const userPrompt = `여행지: ${params.trip.destination} (${params.trip.country})
기간: ${params.trip.startDate} ~ ${params.trip.endDate} (${dur.label})
인원: ${params.trip.companions.length}명 | 총 예산: ${formatKRW(params.trip.totalBudgetKRW)}
추가 요청: ${params.focusNote || '항공, 숙소, 핵심 패스 시세와 특가 잡는 팁 위주로 알려주세요.'}`;

  const res = await runAICompletion(params.config, {
    systemPrompt,
    userPrompt,
    expectJson: true,
    maxTokens: 1400,
    temperature: 0.5,
  });

  const parsed = extractJsonObject<{
    summary?: string;
    flightRange?: string;
    stayRange?: string;
    dailyFoodBudget?: string;
    recommendedAreas?: AreaRecommendation[];
    bestTimingTips?: string[];
    moneySavingTips?: string[];
    suggestedPrepItems?: Array<{
      category?: PrepCategory;
      title?: string;
      provider?: string;
      estimatedKRW?: number;
      dealPriceKRW?: number;
      isHotDeal?: boolean;
      dealNote?: string;
    }>;
  }>(res.text);

  if (!parsed) {
    const fallback = buildDemoPrepBriefing({ trip: params.trip, persona: params.persona });
    return {
      briefing: { ...fallback.briefing, summary: res.text, isDemo: false },
      suggestedPrepItems: [],
      isDemo: false,
    };
  }

  const validCats: PrepCategory[] = ['flight', 'stay', 'pass', 'sim', 'insurance', 'etc'];
  const suggestedPrepItems: PrepItem[] = Array.isArray(parsed.suggestedPrepItems)
    ? parsed.suggestedPrepItems
        .filter((item) => item?.title)
        .slice(0, 6)
        .map((item) => ({
          id: createId('prep'),
          category: validCats.includes(item.category as PrepCategory)
            ? (item.category as PrepCategory)
            : 'etc',
          title: String(item.title).trim(),
          provider: item.provider?.trim(),
          estimatedKRW: Math.max(0, Math.round(Number(item.estimatedKRW) || 0)),
          dealPriceKRW: item.dealPriceKRW
            ? Math.max(0, Math.round(Number(item.dealPriceKRW) || 0))
            : undefined,
          isHotDeal: Boolean(item.isHotDeal),
          dealNote: item.dealNote?.trim(),
          status: 'watching',
        }))
    : [];

  return {
    briefing: {
      summary: parsed.summary?.trim() || '시세 브리핑이 준비됐어요.',
      flightRange: parsed.flightRange?.trim() || '시즌별 변동',
      stayRange: parsed.stayRange?.trim() || '지역별 상이',
      dailyFoodBudget: parsed.dailyFoodBudget?.trim() || '1일 5~8만원',
      recommendedAreas: Array.isArray(parsed.recommendedAreas)
        ? parsed.recommendedAreas
            .filter((a) => a?.name)
            .slice(0, 3)
            .map((a) => ({
              name: String(a.name).trim(),
              vibe: String(a.vibe || '').trim(),
              avgNightKRW: String(a.avgNightKRW || '').trim(),
              pros: String(a.pros || '').trim(),
              cons: a.cons ? String(a.cons).trim() : undefined,
            }))
        : [],
      bestTimingTips: Array.isArray(parsed.bestTimingTips)
        ? parsed.bestTimingTips.filter(Boolean).slice(0, 4)
        : [],
      moneySavingTips: Array.isArray(parsed.moneySavingTips)
        ? parsed.moneySavingTips.filter(Boolean).slice(0, 4)
        : [],
      updatedAt: new Date().toISOString(),
      isDemo: false,
    },
    suggestedPrepItems,
    isDemo: false,
  };
}

/** Stage 2: 여행 계획 — 내 스타일에 맞춘 일자별 타임라인 자동 생성 */
export async function generateItineraryWithAI(params: {
  config: AIProviderConfig;
  state: TravelMemoryState;
  trip: Trip;
  persona: TravelPersona;
  extraRequest?: string;
}): Promise<{ itinerary: ItineraryDay[]; isDemo: boolean }> {
  if (params.config.demoMode || !isAIConfigured(params.config)) {
    return {
      itinerary: buildDemoItinerary({
        trip: params.trip,
        profile: params.state.profile,
        persona: params.persona,
      }),
      isDemo: true,
    };
  }

  const dates = getTripDates(params.trip.startDate, params.trip.endDate);
  const memory = buildTravelMemoryContext(params.state);

  const systemPrompt = `${params.persona.systemPrompt}

${memory}

사용자의 여행 스타일(페이스, 관심사, 식이/기피사항, 예산)과 준비 완료된 항공/숙소 정보를 반영해 동선 낭비 없는 일자별 일정을 작성하세요.
반드시 아래 JSON 형식으로만 응답하세요:
{
  "days": [
    {
      "dayNumber": 1,
      "theme": "그날의 테마 한 줄",
      "items": [
        {
          "time": "10:00",
          "title": "장소 또는 활동명",
          "location": "지역/구역명",
          "category": "spot" | "food" | "cafe" | "transit" | "stay" | "shopping" | "flight",
          "estimatedKRW": 예상원화숫자,
          "bookingNeeded": false,
          "notes": "짧은 팁이나 추천 메뉴"
        }
      ]
    }
  ]
}`;

  const userPrompt = `${params.trip.destination} (${params.trip.country}) ${dates.length}일 일정 (${params.trip.startDate} ~ ${params.trip.endDate})을 내 스타일에 맞춰 Day 1부터 Day ${dates.length}까지 빠짐없이 짜주세요.
추가 요청: ${params.extraRequest || '동선이 자연스럽고 현지 맛집과 휴식이 조화로운 일정으로 부탁해요.'}`;

  const res = await runAICompletion(params.config, {
    systemPrompt,
    userPrompt,
    expectJson: true,
    maxTokens: 2400,
    temperature: 0.6,
  });

  const parsed = extractJsonObject<{
    days?: Array<{
      dayNumber?: number;
      theme?: string;
      items?: Array<{
        time?: string;
        title?: string;
        location?: string;
        category?: ItineraryCategory;
        estimatedKRW?: number;
        bookingNeeded?: boolean;
        notes?: string;
      }>;
    }>;
  }>(res.text);

  if (!parsed || !Array.isArray(parsed.days) || parsed.days.length === 0) {
    return {
      itinerary: buildDemoItinerary({
        trip: params.trip,
        profile: params.state.profile,
        persona: params.persona,
      }),
      isDemo: false,
    };
  }

  const validCats: ItineraryCategory[] = [
    'spot',
    'food',
    'cafe',
    'transit',
    'stay',
    'shopping',
    'flight',
  ];

  const itinerary: ItineraryDay[] = dates.map((date, idx) => {
    const matched = parsed.days?.find((d) => d.dayNumber === idx + 1) ?? parsed.days?.[idx];
    const items = Array.isArray(matched?.items)
      ? matched.items
          .filter((it) => it?.title)
          .slice(0, 10)
          .map((it) => ({
            id: createId(`it_${idx + 1}`),
            time: String(it.time || '12:00').trim().slice(0, 10),
            title: String(it.title).trim(),
            location: it.location?.trim(),
            category: validCats.includes(it.category as ItineraryCategory)
              ? (it.category as ItineraryCategory)
              : 'spot',
            estimatedKRW: it.estimatedKRW
              ? Math.max(0, Math.round(Number(it.estimatedKRW) || 0))
              : undefined,
            bookingNeeded: Boolean(it.bookingNeeded),
            booked: false,
            notes: it.notes?.trim(),
            completed: false,
          }))
      : [];

    return {
      dayNumber: idx + 1,
      date,
      theme: matched?.theme?.trim() || `Day ${idx + 1} 일정`,
      items,
    };
  });

  return { itinerary, isDemo: false };
}

/** Stage 2b: 비 오는 날 / 컨디션 저하 시 해당 일자 플랜 B 대체 코스 생성 */
export async function generatePlanBForDayWithAI(params: {
  config: AIProviderConfig;
  state: TravelMemoryState;
  trip: Trip;
  day: ItineraryDay;
  persona: TravelPersona;
  reason: string;
}): Promise<{ theme: string; items: ItineraryItem[]; note: string; isDemo: boolean }> {
  if (params.config.demoMode || !isAIConfigured(params.config)) {
    return {
      ...buildDemoPlanBForDay({
        trip: params.trip,
        day: params.day,
        reason: params.reason,
      }),
      isDemo: true,
    };
  }

  const memory = buildTravelMemoryContext(params.state);
  const systemPrompt = `${params.persona.systemPrompt}

${memory}

특정 날에 비가 오거나 피곤할 때 쓸 수 있는 실내 중심/이동 최소화 플랜 B 대체 일정을 제안하세요.
반드시 아래 JSON 형식으로만 응답하세요:
{
  "theme": "플랜 B 테마 한 줄",
  "note": "왜 이 대체 코스가 좋은지 1문장 설명",
  "items": [
    {
      "time": "10:30",
      "title": "장소 또는 활동명",
      "location": "지역/구역",
      "category": "spot" | "food" | "cafe" | "transit" | "stay" | "shopping" | "flight",
      "estimatedKRW": 예상원화숫자,
      "notes": "짧은 팁"
    }
  ]
}`;

  const res = await runAICompletion(params.config, {
    systemPrompt,
    userPrompt: `${params.trip.destination} Day ${params.day.dayNumber} (${params.day.theme})의 대체 플랜 B를 짜주세요. 상황: ${params.reason}`,
    expectJson: true,
    maxTokens: 1100,
    temperature: 0.6,
  });

  const parsed = extractJsonObject<{
    theme?: string;
    note?: string;
    items?: Array<Partial<ItineraryItem>>;
  }>(res.text);

  const validCats: ItineraryCategory[] = [
    'spot',
    'food',
    'cafe',
    'transit',
    'stay',
    'shopping',
    'flight',
  ];

  if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) {
    return {
      ...buildDemoPlanBForDay({
        trip: params.trip,
        day: params.day,
        reason: params.reason,
      }),
      isDemo: false,
    };
  }

  return {
    theme: parsed.theme?.trim() || `Day ${params.day.dayNumber} 플랜 B`,
    note: parsed.note?.trim() || '실내 위주의 여유로운 대체 코스예요.',
    items: parsed.items
      .filter((it) => it?.title)
      .slice(0, 6)
      .map((it) => ({
        id: createId(`pb_${params.day.dayNumber}`),
        time: String(it.time || '12:00').trim().slice(0, 10),
        title: String(it.title).trim(),
        location: it.location?.trim(),
        category: validCats.includes(it.category as ItineraryCategory)
          ? (it.category as ItineraryCategory)
          : 'spot',
        estimatedKRW: it.estimatedKRW
          ? Math.max(0, Math.round(Number(it.estimatedKRW) || 0))
          : undefined,
        notes: it.notes?.trim(),
      })),
    isDemo: false,
  };
}

/** Stage 4b: 여행 사진 · 베스트컷 기반 SNS/일기 캡션 자동 생성 */
export async function generatePhotoDiaryCaptionWithAI(params: {
  config: AIProviderConfig;
  state: TravelMemoryState;
  trip: Trip;
  persona: TravelPersona;
}): Promise<{ caption: string; isDemo: boolean }> {
  if (params.config.demoMode || !isAIConfigured(params.config)) {
    return { caption: buildDemoPhotoDiaryCaption(params.trip), isDemo: true };
  }

  const best = params.trip.photos
    .filter((p) => p.isBestShot)
    .map((p) => p.caption)
    .filter(Boolean);
  const all = params.trip.photos
    .map((p) => p.caption)
    .filter(Boolean)
    .slice(0, 8);

  const memory = buildTravelMemoryContext(params.state);
  const res = await runAICompletion(params.config, {
    systemPrompt: `${params.persona.systemPrompt}\n\n${memory}`,
    userPrompt: `이번 ${params.trip.title} 여행의 베스트컷/사진 메모(${(best.length > 0 ? best : all).join(', ') || params.trip.destination})를 바탕으로 인스타그램/여행 일기에 바로 올릴 수 있는 담백하고 감성적인 3~4줄 캡션과 해시태그 4개를 써주세요.`,
    maxTokens: 350,
    temperature: 0.8,
  });

  return { caption: res.text.trim(), isDemo: false };
}

/** Stage 3a: 여행 중 — AI 맞춤 준비물 추천 */
export async function generatePackingListWithAI(params: {
  config: AIProviderConfig;
  state: TravelMemoryState;
  trip: Trip;
  persona: TravelPersona;
}): Promise<{ items: PackingItem[]; isDemo: boolean }> {
  if (params.config.demoMode || !isAIConfigured(params.config)) {
    return { items: buildDemoPackingSuggestions(params.trip), isDemo: true };
  }

  const existing = params.trip.packingList.map((p) => p.name).join(', ');
  const memory = buildTravelMemoryContext(params.state);

  const systemPrompt = `${params.persona.systemPrompt}

${memory}

여행지, 계절(날짜), 일정, 사용자 스타일에 맞춰 빠뜨리기 쉬운 맞춤 준비물을 추천하세요. 이미 목록에 있는 항목은 중복 추천하지 마세요.
반드시 아래 JSON 형식으로만 응답하세요:
{
  "items": [
    {
      "category": "docs" | "clothes" | "electronics" | "toiletries" | "medicine" | "etc",
      "name": "준비물 이름",
      "quantity": 1,
      "essential": true
    }
  ]
}`;

  const userPrompt = `여행지: ${params.trip.destination} (${params.trip.startDate} ~ ${params.trip.endDate})
이미 있는 준비물: ${existing || '없음'}
추가로 챙기면 좋은 핵심 준비물 6~10개를 추천해주세요.`;

  const res = await runAICompletion(params.config, {
    systemPrompt,
    userPrompt,
    expectJson: true,
    maxTokens: 900,
    temperature: 0.5,
  });

  const parsed = extractJsonObject<{
    items?: Array<{
      category?: PackingCategory;
      name?: string;
      quantity?: number;
      essential?: boolean;
    }>;
  }>(res.text);

  if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) {
    return { items: buildDemoPackingSuggestions(params.trip), isDemo: false };
  }

  const validCats: PackingCategory[] = [
    'docs',
    'clothes',
    'electronics',
    'toiletries',
    'medicine',
    'etc',
  ];

  const items: PackingItem[] = parsed.items
    .filter((i) => i?.name)
    .slice(0, 12)
    .map((i) => ({
      id: createId('pack'),
      category: validCats.includes(i.category as PackingCategory)
        ? (i.category as PackingCategory)
        : 'etc',
      name: String(i.name).trim(),
      quantity: Math.max(1, Math.round(Number(i.quantity) || 1)),
      essential: Boolean(i.essential),
      packed: false,
    }));

  return { items, isDemo: false };
}

/** Stage 3b: 여행 중 — 영수증 사진 / 텍스트 AI 지출 자동 인식 */
export async function parseReceiptWithAI(params: {
  config: AIProviderConfig;
  trip: Trip;
  description: string;
  imageUri?: string;
}): Promise<{
  title: string;
  category: ExpenseCategory;
  amountOriginal: number;
  currency: string;
  memo: string;
  isDemo: boolean;
}> {
  if (params.config.demoMode || !isAIConfigured(params.config)) {
    return {
      ...buildDemoReceiptParse({
        description: params.description,
        currency: params.trip.currency,
      }),
      isDemo: true,
    };
  }

  const attachments: MediaAttachment[] = [];
  if (params.imageUri) {
    const encoded = await readUriAsBase64(params.imageUri);
    attachments.push({
      kind: 'image',
      mimeType: encoded.mimeType.startsWith('image/') ? encoded.mimeType : 'image/jpeg',
      base64: encoded.base64,
      label: '여행 영수증 사진',
    });
  }

  const systemPrompt = `당신은 여행 영수증 및 지출 메모를 정확히 파싱하는 회계 도우미입니다.
반드시 아래 JSON 형식으로만 응답하세요:
{
  "title": "상호명 또는 지출 내용 요약 (한국어 25자 이내)",
  "category": "food" | "transit" | "stay" | "shopping" | "activity" | "flight" | "etc",
  "amountOriginal": 총결제금액숫자,
  "currency": "통화코드(예: ${params.trip.currency} 또는 KRW)",
  "memo": "주요 품목이나 특이사항 1줄"
}`;

  const userPrompt = `현재 여행지: ${params.trip.destination}, 기본 통화: ${params.trip.currency}
메모: ${params.description || '첨부된 영수증 사진의 총 결제 금액과 상호를 읽어주세요.'}`;

  const res = await runAICompletion(params.config, {
    systemPrompt,
    userPrompt,
    attachments,
    expectJson: true,
    maxTokens: 500,
    temperature: 0.2,
  });

  const parsed = extractJsonObject<{
    title?: string;
    category?: ExpenseCategory;
    amountOriginal?: number;
    currency?: string;
    memo?: string;
  }>(res.text);

  const validCats: ExpenseCategory[] = [
    'food',
    'transit',
    'stay',
    'shopping',
    'activity',
    'flight',
    'etc',
  ];

  if (!parsed) {
    return {
      ...buildDemoReceiptParse({
        description: params.description,
        currency: params.trip.currency,
      }),
      memo: res.text.slice(0, 120),
      isDemo: false,
    };
  }

  return {
    title: parsed.title?.trim() || params.description || '영수증 지출',
    category: validCats.includes(parsed.category as ExpenseCategory)
      ? (parsed.category as ExpenseCategory)
      : 'etc',
    amountOriginal: Math.max(0, Number(parsed.amountOriginal) || 0),
    currency: (parsed.currency?.trim().toUpperCase() || params.trip.currency).slice(0, 6),
    memo: parsed.memo?.trim() || '',
    isDemo: false,
  };
}

/** Stage 4: 여행 완료 — AI 여행 결산 & 회고록 리포트 생성 */
export async function generateWrapUpReportWithAI(params: {
  config: AIProviderConfig;
  state: TravelMemoryState;
  trip: Trip;
  persona: TravelPersona;
}): Promise<WrapUpReport> {
  if (params.config.demoMode || !isAIConfigured(params.config)) {
    return buildDemoWrapUpReport({ trip: params.trip, persona: params.persona });
  }

  const budget = computeBudgetSummary(params.trip.expenses, params.trip.totalBudgetKRW);
  const settlement = computeSettlement(params.trip.expenses, params.trip.companions);
  const memory = buildTravelMemoryContext(params.state);

  const photoCaptions = params.trip.photos
    .slice(0, 10)
    .map((p) => `${p.isBestShot ? '[베스트]' : ''}${p.caption || p.location || '사진'}`)
    .join(', ');

  const systemPrompt = `${params.persona.systemPrompt}

${memory}

여행을 마친 사용자에게 지출 결산, 정산 결과, 사진 추억을 엮어 따뜻한 여행 회고 리포트를 작성해주세요.
반드시 아래 JSON 형식으로만 응답하세요:
{
  "headline": "이 여행을 한 줄로 정의하는 제목",
  "summary": "캐릭터 말투로 2~3문장 여행 총평",
  "highlights": ["핵심 하이라이트/지표 1", "하이라이트 2", "하이라이트 3"],
  "spendingInsight": "지출 패턴 분석 및 잘한 점/아쉬운 점 1~2문장",
  "nextTripTip": "다음 여행을 위한 맞춤 팁 1문장"
}`;

  const userPrompt = `총 예산 ${formatKRW(params.trip.totalBudgetKRW)} 중 ${formatKRW(budget.totalSpentKRW)} 사용 (${params.trip.expenses.length}건).
정산 송금: ${settlement.transfers.map((t) => `${t.from}→${t.to} ${formatKRW(t.amountKRW)}`).join(', ') || '없음'}
사진 메모: ${photoCaptions || '아직 없음'}
이 여행의 결산 리포트를 JSON으로 작성해주세요.`;

  const res = await runAICompletion(params.config, {
    systemPrompt,
    userPrompt,
    expectJson: true,
    maxTokens: 900,
    temperature: 0.7,
  });

  const parsed = extractJsonObject<{
    headline?: string;
    summary?: string;
    highlights?: string[];
    spendingInsight?: string;
    nextTripTip?: string;
  }>(res.text);

  return {
    headline: parsed?.headline?.trim() || `${params.trip.title} 여행 결산`,
    summary: parsed?.summary?.trim() || res.text,
    highlights:
      Array.isArray(parsed?.highlights) && parsed.highlights.length > 0
        ? parsed.highlights.filter(Boolean).slice(0, 4)
        : [`총 지출 ${formatKRW(budget.totalSpentKRW)}`],
    spendingInsight:
      parsed?.spendingInsight?.trim() ||
      `총 ${params.trip.expenses.length}건의 지출이 깔끔하게 정리되었습니다.`,
    nextTripTip:
      parsed?.nextTripTip?.trim() ||
      '좋았던 숙소와 맛집을 여행 메모리에 남겨두면 다음 여행에 바로 활용할 수 있어요.',
    createdAt: new Date().toISOString(),
    personaId: params.persona.id,
    isDemo: false,
  };
}

/** AI Chat with streaming + in-app action execution */
export async function sendTravelChatWithAI(params: {
  config: AIProviderConfig;
  state: TravelMemoryState;
  persona: TravelPersona;
  priorMessages: ChatMessage[];
  personaNameById: (id: string) => string | undefined;
  userMessage: string;
  imageUri?: string;
  onDelta?: (visibleText: string) => void;
}): Promise<ParsedTravelReply & { isDemo: boolean; streamed: boolean }> {
  const trip =
    params.state.trips.find((t) => t.id === params.state.activeTripId) ??
    params.state.trips[0];

  if (params.config.demoMode || !isAIConfigured(params.config)) {
    return {
      text: buildDemoChatReply({
        userMessage: params.userMessage,
        persona: params.persona,
        trip,
      }),
      actions: [],
      suggestions: ['항공·숙소 특가 타이밍 알려줘', '내 스타일 일정 팁', 'AI 키 연결 방법'],
      isDemo: true,
      streamed: false,
    };
  }

  const memory = buildTravelMemoryContext(params.state);
  const history = buildChatHistory(
    params.priorMessages,
    params.persona,
    params.personaNameById
  );

  const attachments: MediaAttachment[] = [];
  if (params.imageUri) {
    const encoded = await readUriAsBase64(params.imageUri);
    attachments.push({
      kind: 'image',
      mimeType: encoded.mimeType.startsWith('image/') ? encoded.mimeType : 'image/jpeg',
      base64: encoded.base64,
      label: '사용자가 보낸 여행 사진/영수증',
    });
  }

  let streamed = false;

  const res = await runAICompletion(params.config, {
    systemPrompt: `${params.persona.systemPrompt}

${memory}

${buildTravelActionInstructions()}`,
    history,
    userPrompt:
      params.userMessage ||
      (params.imageUri
        ? '이 사진 봐줘. 영수증이면 금액/항목 정리해주고, 여행 사진/메뉴판이면 추천이나 팁 알려줘.'
        : ''),
    attachments,
    maxTokens: 2048,
    temperature: 0.75,
    onDelta: params.onDelta
      ? (full) => {
          streamed = true;
          params.onDelta?.(visibleStreamText(full));
        }
      : undefined,
  });

  return { ...parseTravelReply(res.text), isDemo: false, streamed };
}
