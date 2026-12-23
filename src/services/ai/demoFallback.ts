import {
  AreaRecommendation,
  DealBriefing,
  DestinationRecommendation,
  DestinationVibe,
  ExpenseCategory,
  ItineraryDay,
  ItineraryItem,
  PackingItem,
  PrepItem,
  TravelPersona,
  TravelStyleProfile,
  Trip,
  WrapUpReport,
} from '../../types';
import { computeBudgetSummary, formatKRW } from '../../utils/currency';
import { createId, getTripDates, getTripNightsAndDays } from '../../utils/date';
import { computeSettlement } from '../../utils/settlement';
import { INTEREST_LABELS, PACE_LABELS } from '../../utils/tripDefaults';

interface DestinationCandidate extends Omit<DestinationRecommendation, 'id'> {
  vibes: DestinationVibe[];
  minDays: number;
  maxBudgetKRW: number;
}

const DEMO_DESTINATIONS: DestinationCandidate[] = [
  {
    destination: '제주',
    country: '한국',
    currency: 'KRW',
    recommendedNights: 2,
    estimatedTotalKRW: 480000,
    flightEstimateKRW: 110000,
    stayEstimateKRW: 200000,
    dealHighlight: '평일 왕복 7~11만원대',
    reason: '비행 1시간, 환전·여권 없이 바로 떠나 오션뷰 카페와 흑돼지·해산물을 여유롭게 즐기기 좋아요.',
    bestFor: '짧은 힐링 · 카페 · 자연',
    vibes: ['relax', 'nature', 'budget_deal'],
    minDays: 2,
    maxBudgetKRW: 600000,
  },
  {
    destination: '후쿠오카',
    country: '일본',
    currency: 'JPY',
    recommendedNights: 2,
    estimatedTotalKRW: 680000,
    flightEstimateKRW: 210000,
    stayEstimateKRW: 240000,
    dealHighlight: 'LCC 특가 17~22만원대',
    reason: '공항에서 시내까지 지하철 5분! 모츠나베·라멘·유후인 온천까지 2박 3일로 가장 밀도 있게 다녀올 수 있어요.',
    bestFor: '초단거리 미식 · 가성비',
    vibes: ['food_city', 'budget_deal', 'relax'],
    minDays: 2,
    maxBudgetKRW: 900000,
  },
  {
    destination: '오사카',
    country: '일본',
    currency: 'JPY',
    recommendedNights: 3,
    estimatedTotalKRW: 920000,
    flightEstimateKRW: 250000,
    stayEstimateKRW: 360000,
    dealHighlight: '화·수 출발 22만원대',
    reason: '도톤보리 미식·쇼핑에 교토 감성 산책까지 한 번에 묶기 좋고, 항공편이 많아 특가 잡기 가장 쉬워요.',
    bestFor: '맛집 · 쇼핑 · 교토 당일치기',
    vibes: ['food_city', 'budget_deal'],
    minDays: 3,
    maxBudgetKRW: 1100000,
  },
  {
    destination: '타이베이',
    country: '대만',
    currency: 'TWD',
    recommendedNights: 3,
    estimatedTotalKRW: 860000,
    flightEstimateKRW: 260000,
    stayEstimateKRW: 330000,
    dealHighlight: '겨울·봄 쾌적 + 야시장 가성비',
    reason: '우육면·샤오롱바오·야시장 먹거리와 지우펀/예류 근교 풍경까지, 식비 부담이 적어 만족도가 높아요.',
    bestFor: '미식 · 감성 골목 · 가성비',
    vibes: ['food_city', 'budget_deal', 'nature'],
    minDays: 3,
    maxBudgetKRW: 1000000,
  },
  {
    destination: '다낭',
    country: '베트남',
    currency: 'VND',
    recommendedNights: 3,
    estimatedTotalKRW: 890000,
    flightEstimateKRW: 290000,
    stayEstimateKRW: 320000,
    dealHighlight: '5성급 리조트 1박 10만원대',
    reason: '가성비 최고급 리조트·마사지·호이안 야경까지, 적은 예산으로도 럭셔리 휴양 느낌을 낼 수 있어요.',
    bestFor: '리조트 휴양 · 가성비 · 호이안',
    vibes: ['relax', 'budget_deal', 'nature'],
    minDays: 3,
    maxBudgetKRW: 1100000,
  },
  {
    destination: '삿포로',
    country: '일본',
    currency: 'JPY',
    recommendedNights: 3,
    estimatedTotalKRW: 1180000,
    flightEstimateKRW: 340000,
    stayEstimateKRW: 450000,
    dealHighlight: '겨울 설경 · 오타루 감성',
    reason: '징기스칸·스프카레·온천과 오타루 운하 풍경이 압도적이라 계절 감성 여행으로 최고예요.',
    bestFor: '자연 풍경 · 온천 · 미식',
    vibes: ['nature', 'relax', 'food_city'],
    minDays: 3,
    maxBudgetKRW: 1500000,
  },
  {
    destination: '방콕',
    country: '태국',
    currency: 'THB',
    recommendedNights: 4,
    estimatedTotalKRW: 1150000,
    flightEstimateKRW: 390000,
    stayEstimateKRW: 400000,
    dealHighlight: '루프탑 · 5성 호텔 가성비',
    reason: '화려한 루프탑 야경, 수준 높은 카페와 태국 미식, 마사지까지 도시와 휴양의 밸런스가 완벽해요.',
    bestFor: '호캉스 · 미식 · 야경',
    vibes: ['relax', 'food_city'],
    minDays: 4,
    maxBudgetKRW: 1400000,
  },
  {
    destination: '발리',
    country: '인도네시아',
    currency: 'USD',
    recommendedNights: 5,
    estimatedTotalKRW: 1750000,
    flightEstimateKRW: 650000,
    stayEstimateKRW: 600000,
    dealHighlight: '우붓 풀빌라 · 스미냑 비치',
    reason: '정글 뷰 풀빌라와 서핑·선셋 비치클럽을 느긋하게 즐기는 궁극의 힐링 여행지예요.',
    bestFor: '장기 휴양 · 자연 · 감성 숙소',
    vibes: ['relax', 'nature'],
    minDays: 5,
    maxBudgetKRW: 2500000,
  },
  {
    destination: '바르셀로나',
    country: '스페인',
    currency: 'EUR',
    recommendedNights: 5,
    estimatedTotalKRW: 2450000,
    flightEstimateKRW: 1150000,
    stayEstimateKRW: 780000,
    dealHighlight: '비수기 직항/경유 특가 90만원대',
    reason: '가우디 건축, 지중해 해변, 타파스 미식까지 하루하루가 영화 같은 유럽 대표 도시예요.',
    bestFor: '건축 · 미식 · 유럽 감성',
    vibes: ['food_city', 'nature'],
    minDays: 5,
    maxBudgetKRW: 3500000,
  },
];

export function buildDemoDestinationRecommendations(params: {
  days: number;
  budgetKRW: number;
  vibe: DestinationVibe;
}): DestinationRecommendation[] {
  const scored = DEMO_DESTINATIONS.map((c) => {
    let score = 0;
    if (c.vibes.includes(params.vibe)) score += 3;
    if (c.estimatedTotalKRW <= params.budgetKRW * 1.15) score += 3;
    else if (c.estimatedTotalKRW <= params.budgetKRW * 1.4) score += 1;
    if (Math.abs(c.recommendedNights + 1 - params.days) <= 1) score += 2;
    return { candidate: c, score };
  })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  return scored.map(({ candidate }, idx) => ({
    id: createId(`dest_${idx}`),
    destination: candidate.destination,
    country: candidate.country,
    currency: candidate.currency,
    recommendedNights: Math.max(1, Math.min(candidate.recommendedNights, Math.max(1, params.days - 1))),
    estimatedTotalKRW: candidate.estimatedTotalKRW,
    flightEstimateKRW: candidate.flightEstimateKRW,
    stayEstimateKRW: candidate.stayEstimateKRW,
    dealHighlight: candidate.dealHighlight,
    reason: candidate.reason,
    bestFor: candidate.bestFor,
  }));
}

export function buildDemoPrepBriefing(params: {
  trip: Trip;
  persona: TravelPersona;
}): { briefing: DealBriefing; suggestedPrepItems: PrepItem[] } {
  const { trip, persona } = params;
  const dur = getTripNightsAndDays(trip.startDate, trip.endDate);
  const isIntl = trip.currency !== 'KRW';
  const nights = Math.max(1, dur.nights);

  const briefing: DealBriefing = {
    summary: `${persona.emoji} ${trip.destination} ${dur.label} (${trip.companions.length}인) 시세 브리핑이에요. 출발 3~6주 전 항공 특가와 무료취소 숙소 선점을 병행하면 정가 대비 18~25% 아낄 수 있어요! (체험 모드 — AI 키 연결 시 실시간 맞춤 분석)`,
    flightRange: isIntl
      ? `왕복 28만 ~ 45만원 (화·수 LCC 특가 24~30만원대)`
      : `왕복 9만 ~ 18만원 (KTX·저가항공 얼리버드 기준)`,
    stayRange: isIntl
      ? `1박 13만 ~ 21만원 (총 ${nights}박 약 ${formatKRW(nights * 165000)})`
      : `1박 9만 ~ 16만원 (총 ${nights}박 약 ${formatKRW(nights * 120000)})`,
    dailyFoodBudget: isIntl
      ? `1일 1인 5만 ~ 8만원 (카페·간식 포함)`
      : `1일 1인 4만 ~ 6.5만원`,
    recommendedAreas: [
      {
        name: `${trip.destination} 중심 역세권`,
        vibe: '교통 · 맛집 접근성 최상',
        avgNightKRW: isIntl ? '16~22만원' : '11~16만원',
        pros: '공항 직통 및 주요 명소 도보·지하철 15분 이내',
        cons: '주말/성수기 가격이 빨리 오르는 편',
      },
      {
        name: `${trip.destination} 로컬 감성 구역`,
        vibe: '조용한 산책 · 카페 · 가성비',
        avgNightKRW: isIntl ? '11~15만원' : '8~12만원',
        pros: '숙소비 25% 절약, 아침 산책과 로컬 맛집 풍부',
        cons: '핵심 번화가까지 대중교통 15~25분 소요',
      },
    ] as AreaRecommendation[],
    bestTimingTips: [
      '화요일·수요일 출발 항공편이 금·토 출발보다 평균 15~22% 저렴해요.',
      '숙소는 무료 취소 조건으로 1차 선점 후 출발 10~14일 전 특가 재검색이 가장 안전해요.',
      '인기 전망대·맛집·교통 패스는 출발 2~4주 전 사전 예약 시 현장가보다 10~20% 절약돼요.',
    ],
    moneySavingTips: [
      isIntl
        ? `${trip.currency} 환전 수수료 무료 트래블카드 + 소액 비상 현금 조합 추천`
        : '지역 숙박 할인 쿠폰 및 카드사 여행 청구할인 이벤트 먼저 체크',
      '공항 ↔ 도심 교통권은 왕복 온라인 사전 예매가 현장 발권보다 저렴합니다.',
      '현지 쇼핑 시 면세 기준 금액과 추가 할인 쿠폰을 미리 저장해두세요.',
    ],
    updatedAt: new Date().toISOString(),
    isDemo: true,
  };

  const suggestedPrepItems: PrepItem[] = [
    {
      id: createId('prep'),
      category: 'flight',
      title: `${trip.destination} 왕복 특가 항공권`,
      provider: '구글 항공편 · 스카이스캐너',
      estimatedKRW: isIntl ? 360000 : 130000,
      dealPriceKRW: isIntl ? 285000 : 98000,
      isHotDeal: true,
      dealNote: '수하물 포함 총액 기준 비교 추천',
      status: 'watching',
    },
    {
      id: createId('prep'),
      category: 'stay',
      title: `${trip.destination} 중심가 역세권 숙소 (${nights}박)`,
      provider: '아고다 · 부킹닷컴',
      estimatedKRW: (isIntl ? 165000 : 120000) * nights,
      dealPriceKRW: (isIntl ? 138000 : 99000) * nights,
      isHotDeal: true,
      dealNote: '무료취소 + 카드사 10~12% 할인코드 적용 가능',
      status: 'searching',
    },
    {
      id: createId('prep'),
      category: 'insurance',
      title: `${dur.label} 여행자보험`,
      provider: '카카오페이 · 토스 비교',
      estimatedKRW: 12000,
      dealPriceKRW: 8900,
      dealNote: '휴대품 손해 + 항공기 지연 특약 포함 추천',
      status: 'searching',
    },
  ];

  return { briefing, suggestedPrepItems };
}

export function buildDemoItinerary(params: {
  trip: Trip;
  profile: TravelStyleProfile;
  persona: TravelPersona;
}): ItineraryDay[] {
  const { trip, profile } = params;
  const dates = getTripDates(trip.startDate, trip.endDate);
  const interests = profile.interests.map((i) => INTEREST_LABELS[i]).slice(0, 2).join(' · ') || '로컬 산책';
  const paceLabel = PACE_LABELS[profile.pace];
  const isRelaxed = profile.pace === 'relaxed';

  return dates.map((date, idx) => {
    const dayNum = idx + 1;
    const isFirst = idx === 0;
    const isLast = idx === dates.length - 1 && dates.length > 1;

    if (isFirst) {
      return {
        dayNumber: dayNum,
        date,
        theme: `${trip.destination} 도착 & 첫 동네 워밍업 (${paceLabel})`,
        items: [
          {
            id: createId(`it_${dayNum}`),
            time: '12:00',
            title: `${trip.destination} 도착 및 시내 이동`,
            location: '공항 / 역 → 숙소',
            category: 'transit',
            estimatedKRW: 25000,
            notes: '체크인 전 짐 보관 활용',
          },
          {
            id: createId(`it_${dayNum}`),
            time: '15:00',
            title: '숙소 체크인 & 잠깐 휴식',
            location: `${trip.destination} 숙소`,
            category: 'stay',
          },
          {
            id: createId(`it_${dayNum}`),
            time: '17:00',
            title: `${trip.destination} 대표 전망대 · 노을 스팟`,
            location: `${trip.destination} 중심가`,
            category: 'spot',
            estimatedKRW: 22000,
            bookingNeeded: true,
            notes: '일몰 40분 전 입장 추천',
          },
          {
            id: createId(`it_${dayNum}`),
            time: '19:30',
            title: '현지인 추천 첫 저녁 식사',
            location: '숙소 인근 맛집 거리',
            category: 'food',
            estimatedKRW: 40000,
          },
        ],
      };
    }

    if (isLast) {
      return {
        dayNumber: dayNum,
        date,
        theme: '여유로운 브런치 · 기념품 마무리 & 귀국',
        items: [
          {
            id: createId(`it_${dayNum}`),
            time: '09:30',
            title: '체크아웃 & 로컬 베이커리 브런치',
            location: '숙소 근처 카페',
            category: 'cafe',
            estimatedKRW: 16000,
          },
          {
            id: createId(`it_${dayNum}`),
            time: '11:30',
            title: '마지막 기념품 · 드럭스토어 쇼핑',
            location: '역사 / 시내 몰',
            category: 'shopping',
            estimatedKRW: 50000,
          },
          {
            id: createId(`it_${dayNum}`),
            time: '14:30',
            title: '공항/역 이동 및 출발',
            location: '출국장',
            category: 'flight',
            estimatedKRW: 25000,
          },
        ],
      };
    }

    const items = [
      {
        id: createId(`it_${dayNum}`),
        time: isRelaxed ? '10:30' : '09:30',
        title: `${trip.destination} 핵심 동네 산책 (${interests})`,
        location: `${trip.destination} 핫플레이스 구역`,
        category: 'spot' as const,
        estimatedKRW: 15000,
      },
      {
        id: createId(`it_${dayNum}`),
        time: '12:30',
        title: '로컬 시그니처 점심 맛집',
        location: '핵심 구역 맛집',
        category: 'food' as const,
        estimatedKRW: 32000,
        bookingNeeded: profile.pace === 'packed',
      },
      {
        id: createId(`it_${dayNum}`),
        time: '14:30',
        title: '감성 디저트 카페 & 포토스팟 휴식',
        location: '골목 카페 거리',
        category: 'cafe' as const,
        estimatedKRW: 14000,
      },
      ...(isRelaxed
        ? []
        : [
            {
              id: createId(`it_${dayNum}`),
              time: '16:30',
              title: '편집숍 · 로컬 마켓 둘러보기',
              location: '쇼핑 아케이드',
              category: 'shopping' as const,
              estimatedKRW: 45000,
            },
          ]),
      {
        id: createId(`it_${dayNum}`),
        time: '19:00',
        title: '저녁 식사 & 야경 산책',
        location: `${trip.destination} 야경 스팟`,
        category: 'food' as const,
        estimatedKRW: 45000,
      },
    ];

    return {
      dayNumber: dayNum,
      date,
      theme: `Day ${dayNum} · ${interests} 집중 코스`,
      items,
    };
  });
}

export function buildDemoPackingSuggestions(trip: Trip): PackingItem[] {
  const isIntl = trip.currency !== 'KRW';
  const extras: Array<Omit<PackingItem, 'id'>> = [
    ...(isIntl
      ? [
          { category: 'docs' as const, name: '여권 사본 + 입국신고 QR 캡처', quantity: 1, essential: true, packed: false },
          { category: 'electronics' as const, name: '돼지코/멀티탭 (110V/220V 확인)', quantity: 1, essential: true, packed: false },
        ]
      : []),
    { category: 'clothes', name: '일교차 대비 얇은 겉옷', quantity: 1, packed: false },
    { category: 'toiletries', name: '휴대용 물티슈 · 핸드크림 · 립밤', quantity: 1, packed: false },
    { category: 'medicine', name: '소화제 · 멀미약 · 발뒤꿈치 패치', quantity: 1, packed: false },
    { category: 'etc', name: '동전지갑 · 지퍼백(영수증/면세품용)', quantity: 1, packed: false },
  ];
  return extras.map((item) => ({ ...item, id: createId('pack') }));
}

export function buildDemoReceiptParse(params: {
  description: string;
  currency: string;
}): {
  title: string;
  category: ExpenseCategory;
  amountOriginal: number;
  currency: string;
  memo: string;
} {
  const text = params.description.trim();
  const numMatch = text.replace(/,/g, '').match(/(\d+(?:\.\d+)?)/);
  const amount = numMatch ? Number(numMatch[1]) : params.currency === 'JPY' ? 1800 : 15000;
  const lower = text.toLowerCase();

  let category: ExpenseCategory = 'food';
  if (/지하철|버스|택시|기차|전철|패스|스이카|교통|공항/.test(lower)) category = 'transit';
  else if (/호텔|숙소|에어비앤비|체크인/.test(lower)) category = 'stay';
  else if (/쇼핑|면세|돈키호테|선물|기념품|옷|드럭/.test(lower)) category = 'shopping';
  else if (/입장|티켓|전망대|박물관|투어/.test(lower)) category = 'activity';
  else if (/항공|비행기/.test(lower)) category = 'flight';

  const cleanTitle =
    text
      .replace(/[\d,.]+/g, '')
      .replace(/원|엔|달러|유로|바트|동|jpy|krw|usd|eur/gi, '')
      .trim() || '현지 영수증 지출';

  return {
    title: cleanTitle.slice(0, 36),
    category,
    amountOriginal: amount,
    currency: params.currency,
    memo: '체험 모드 자동 추정 (AI 키 연결 시 영수증 사진 정밀 인식)',
  };
}

export function buildDemoWrapUpReport(params: {
  trip: Trip;
  persona: TravelPersona;
}): WrapUpReport {
  const { trip, persona } = params;
  const dur = getTripNightsAndDays(trip.startDate, trip.endDate);
  const budget = computeBudgetSummary(trip.expenses, trip.totalBudgetKRW);
  const settlement = computeSettlement(trip.expenses, trip.companions);
  const bestPhotos = trip.photos.filter((p) => p.isBestShot).length;
  const doneTasks = trip.postTripTasks.filter((t) => t.done).length;

  return {
    headline: `${trip.destination} ${dur.label}, 알차고 깔끔하게 완주!`,
    summary: `${persona.emoji} 총 ${formatKRW(budget.totalSpentKRW)}을 사용하며 ${trip.destination} ${dur.label} 여행을 멋지게 마쳤어요. ${
      budget.overBudget
        ? `예산보다 ${formatKRW(Math.abs(budget.remainingKRW))} 조금 초과했지만 만족스러운 경험이었을 거예요!`
        : `예산 내에서 ${formatKRW(budget.remainingKRW)}을 아끼며 알뜰하게 다녀오셨네요!`
    }`,
    highlights: [
      `총 지출 ${formatKRW(budget.totalSpentKRW)} (${trip.expenses.length}건 기록)`,
      settlement.transfers.length > 0
        ? `동행 정산: ${settlement.transfers.map((t) => `${t.from}→${t.to} ${formatKRW(t.amountKRW)}`).join(', ')}`
        : '정산 완료 (추가 송금 필요 없음)',
      `추억 사진 ${trip.photos.length}장 (베스트컷 ${bestPhotos}장) · 사후 정리 ${doneTasks}/${trip.postTripTasks.length} 완료`,
    ],
    spendingInsight:
      budget.byCategory.food >= budget.byCategory.shopping
        ? '식비·카페 비중이 가장 높았던 미식 중심 여행이었어요.'
        : '쇼핑 비중이 돋보였던 득템 여행이었어요. 다음엔 면세 한도와 수하물 무게도 미리 체크해보세요!',
    nextTripTip:
      '마음에 들었던 맛집·숙소와 아쉬웠던 동선 1가지만 메모해두면 다음 여행 계획 속도가 2배 빨라져요.',
    createdAt: new Date().toISOString(),
    personaId: persona.id,
    isDemo: true,
  };
}

export function buildDemoPlanBForDay(params: {
  trip: Trip;
  day: ItineraryDay;
  reason: string;
}): { theme: string; items: ItineraryItem[]; note: string } {
  const dest = params.trip.destination;
  const items: ItineraryItem[] = [
    {
      id: createId(`pb_${params.day.dayNumber}`),
      time: '10:30',
      title: `${dest} 브런치 카페에서 여유로운 시작`,
      location: `${dest} 실내 복합몰 인근`,
      category: 'cafe',
      estimatedKRW: 16000,
      notes: '이동 최소화 · 실내 좌석',
    },
    {
      id: createId(`pb_${params.day.dayNumber}`),
      time: '12:30',
      title: `${dest} 대표 미술관 · 실내 전시 관람`,
      location: `${dest} 중심가`,
      category: 'spot',
      estimatedKRW: 20000,
      notes: '비나 더위·추위 영향 없는 실내 코스',
    },
    {
      id: createId(`pb_${params.day.dayNumber}`),
      time: '15:00',
      title: '백화점 지하 식품관 · 편집숍 실내 쇼핑',
      location: `${dest} 역 직결 쇼핑몰`,
      category: 'shopping',
      estimatedKRW: 45000,
    },
    {
      id: createId(`pb_${params.day.dayNumber}`),
      time: '18:30',
      title: '따뜻한 로컬 저녁 & 휴식',
      location: '숙소 도보권 맛집',
      category: 'food',
      estimatedKRW: 40000,
    },
  ];
  return {
    theme: `Day ${params.day.dayNumber} 플랜 B · 실내 여유 코스`,
    items,
    note: `"${params.reason}" 상황에 맞춰 이동을 줄이고 실내 위주로 바꿨어요.`,
  };
}

export function buildDemoPhotoDiaryCaption(trip: Trip): string {
  const dur = getTripNightsAndDays(trip.startDate, trip.endDate);
  const bestCaptions = trip.photos
    .filter((p) => p.isBestShot)
    .map((p) => p.caption)
    .filter(Boolean)
    .slice(0, 3);
  const highlightLine =
    bestCaptions.length > 0
      ? `가장 기억에 남은 순간은 ${bestCaptions.join(', ')} 🎞️`
      : `${trip.destination}의 골목과 맛있는 음식들로 꽉 채운 시간 🎞️`;

  return `${trip.destination} ${dur.label}, 천천히 걷고 맛있게 먹은 기록 ✈️\n${highlightLine}\n다음에도 또 오고 싶은 순간들만 골라 담아두기.\n\n#${trip.destination}여행 #${trip.country}여행 #여행기록 #TripMemory`;
}

export function buildDemoChatReply(params: {
  userMessage: string;
  persona: TravelPersona;
  trip?: Trip;
}): string {
  const dest = params.trip?.destination ?? '여행지';
  const msg = params.userMessage;
  if (/특가|항공|숙소|비행기|가격/.test(msg)) {
    return `${params.persona.emoji} ${dest} 항공권은 화·수요일 오전 출발이 가장 저렴한 편이고, 숙소는 무료 취소 옵션으로 먼저 잡아둔 뒤 2주 전 특가로 갈아타는 전략이 최고예요!\n\n(체험 모드 — 설정에서 내 AI 키를 연결하면 실시간 맞춤 추천과 자동 기록까지 동작해요)`;
  }
  if (/일정|코스|계획|맛집|뭐/.test(msg)) {
    return `${params.persona.emoji} ${dest} 일정은 하루에 핵심 동네 1~2곳만 묶어서 이동 시간을 줄이는 게 포인트예요. [계획] 탭에서 'AI 일정 자동 생성'을 누르면 내 스타일대로 일자별 타임라인을 짜드릴게요!`;
  }
  if (/정산|돈|비용|예산|지출/.test(msg)) {
    return `${params.persona.emoji} 지출은 [여행] 탭에서 현지 통화로 바로 적으면 원화로 자동 환산되고, [완료] 탭에서 동행자별 송금 금액까지 자동으로 계산해드려요!`;
  }
  return `${params.persona.emoji} "${msg}" 확인했어요! 지금은 체험 모드로 답하고 있어요. [설정 → AI 연결]에서 내 Gemini/OpenAI/Claude 키나 커스텀 에이전트를 꽂으면 내 여행 스타일을 기억하고 지출·준비물·일정을 채팅으로 바로 기록해드려요!`;
}
