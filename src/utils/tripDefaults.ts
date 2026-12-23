import {
  BudgetTier,
  ExpenseCategory,
  ItineraryCategory,
  ItineraryDay,
  PackingCategory,
  PackingItem,
  PhotoCategory,
  PostTripCategory,
  PostTripTask,
  PrepCategory,
  TravelInterest,
  TravelPace,
  Trip,
  TripStage,
} from '../types';
import { addDays, createId, formatDateKey, getTripDates } from './date';
import { getCurrencyPreset } from './currency';

export const PACE_LABELS: Record<TravelPace, string> = {
  relaxed: '여유롭게',
  balanced: '균형 있게',
  packed: '알차게 꽉 채움',
};

export const BUDGET_TIER_LABELS: Record<BudgetTier, string> = {
  budget: '가성비 집중',
  moderate: '합리적 균형',
  luxury: '여유 · 프리미엄',
};

export const INTEREST_LABELS: Record<TravelInterest, string> = {
  food: '맛집 · 미식',
  cafe: '카페 · 디저트',
  nature: '자연 · 풍경',
  culture: '전시 · 로컬문화',
  shopping: '쇼핑',
  photo: '사진 · 인생샷',
  nightlife: '야경 · 펍',
  activity: '액티비티',
};

export const STAGE_LABELS: Record<TripStage, string> = {
  prep: '1. 여행 준비',
  plan: '2. 여행 계획',
  live: '3. 여행 중',
  done: '4. 여행 완료',
};

export const PREP_CATEGORY_LABELS: Record<PrepCategory, string> = {
  flight: '항공권',
  stay: '숙소',
  pass: '교통 · 패스',
  sim: '유심 · eSIM',
  insurance: '여행자보험',
  etc: '기타 예약',
};

export const ITINERARY_CATEGORY_LABELS: Record<ItineraryCategory, string> = {
  spot: '명소',
  food: '식사',
  cafe: '카페',
  transit: '이동',
  stay: '숙소',
  shopping: '쇼핑',
  flight: '항공',
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  food: '식비 · 카페',
  transit: '교통',
  stay: '숙소',
  shopping: '쇼핑',
  activity: '관광 · 입장',
  flight: '항공',
  etc: '기타',
};

export const PACKING_CATEGORY_LABELS: Record<PackingCategory, string> = {
  docs: '필수 서류 · 결제',
  electronics: '전자기기',
  clothes: '의류',
  toiletries: '세면 · 뷰티',
  medicine: '상비약',
  etc: '기타',
};

export const POST_TRIP_CATEGORY_LABELS: Record<PostTripCategory, string> = {
  settlement: '정산',
  photo: '사진 정리',
  admin: '해지 · 영수증',
  laundry: '짐 · 세탁',
  review: '기록 · 리뷰',
};

export const PHOTO_CATEGORY_LABELS: Record<PhotoCategory, string> = {
  scenery: '풍경',
  food: '음식',
  people: '인물',
  receipt: '영수증',
  etc: '기타',
};

export function createDefaultPostTripTasks(): PostTripTask[] {
  return [
    {
      id: createId('post'),
      category: 'settlement',
      title: '동행자 정산 송금 완료 및 영수증 확인',
      done: false,
    },
    {
      id: createId('post'),
      category: 'photo',
      title: '베스트컷 선별 및 원본 클라우드/앨범 백업',
      done: false,
    },
    {
      id: createId('post'),
      category: 'photo',
      title: '동행자와 공유 앨범 링크 나누기',
      done: false,
    },
    {
      id: createId('post'),
      category: 'admin',
      title: '해외 카드 결제 내역·환불(보증금/텍스리펀) 확인',
      done: false,
    },
    {
      id: createId('post'),
      category: 'admin',
      title: 'eSIM / 로밍 / 여행자보험 만료 확인 및 정리',
      done: false,
    },
    {
      id: createId('post'),
      category: 'laundry',
      title: '캐리어 짐 풀기 · 빨래 · 보조배터리 충전',
      done: false,
    },
    {
      id: createId('post'),
      category: 'review',
      title: '재방문하고 싶은 맛집·숙소 메모 남기기',
      done: false,
    },
  ];
}

export function createDefaultPackingList(isInternational: boolean): PackingItem[] {
  const base: Array<Omit<PackingItem, 'id'>> = [
    ...(isInternational
      ? [
          { category: 'docs' as const, name: '여권 (유효기간 6개월 이상)', quantity: 1, essential: true, packed: false },
          { category: 'docs' as const, name: '항공권 / 숙소 바우처 (오프라인 저장)', quantity: 1, essential: true, packed: false },
          { category: 'docs' as const, name: '트래블카드 + 비상 현금', quantity: 1, essential: true, packed: false },
          { category: 'electronics' as const, name: '멀티 어댑터 (변환 플러그)', quantity: 1, essential: true, packed: false },
          { category: 'electronics' as const, name: 'eSIM QR코드 / 유심핀', quantity: 1, essential: true, packed: false },
        ]
      : [
          { category: 'docs' as const, name: '신분증 / 운전면허증', quantity: 1, essential: true, packed: false },
          { category: 'docs' as const, name: '숙소·교통 예약 확인서', quantity: 1, essential: true, packed: false },
        ]),
    { category: 'electronics', name: '보조배터리 + 충전 케이블', quantity: 1, essential: true, packed: false },
    { category: 'clothes', name: '편한 운동화 · 여벌 옷', quantity: 1, essential: true, packed: false },
    { category: 'toiletries', name: '칫솔 · 치약 · 선크림 · 기초 화장품', quantity: 1, packed: false },
    { category: 'medicine', name: '상비약 (두통약 · 소화제 · 밴드)', quantity: 1, packed: false },
    { category: 'etc', name: '접이식 우산 · 에코백', quantity: 1, packed: false },
  ];

  return base.map((item) => ({
    ...item,
    id: createId('pack'),
  }));
}

export function buildEmptyItinerary(startDate: string, endDate: string): ItineraryDay[] {
  return getTripDates(startDate, endDate).map((date, idx) => ({
    dayNumber: idx + 1,
    date,
    theme: idx === 0 ? '도착 & 첫 동네 산책' : `Day ${idx + 1} 일정`,
    items: [],
  }));
}

export function createNewTrip(params: {
  title: string;
  destination: string;
  country: string;
  startDate: string;
  endDate: string;
  currency?: string;
  exchangeRateToKRW?: number;
  totalBudgetKRW?: number;
  companions?: string[];
  styleNote?: string;
}): Trip {
  const currency = (params.currency || 'KRW').toUpperCase();
  const preset = getCurrencyPreset(currency);
  const isIntl = currency !== 'KRW' && !params.country.includes('한국') && !params.country.includes('국내');
  const now = new Date().toISOString();

  return {
    id: createId('trip'),
    title: params.title.trim() || `${params.destination.trim()} 여행`,
    destination: params.destination.trim() || '도쿄',
    country: params.country.trim() || (isIntl ? '해외' : '한국'),
    startDate: params.startDate,
    endDate: params.endDate,
    stage: 'prep',
    companions:
      params.companions && params.companions.length > 0
        ? params.companions.map((c) => c.trim()).filter(Boolean)
        : ['나'],
    currency,
    exchangeRateToKRW:
      params.exchangeRateToKRW && params.exchangeRateToKRW > 0
        ? params.exchangeRateToKRW
        : preset.defaultRateToKRW,
    totalBudgetKRW: Math.max(0, Math.round(params.totalBudgetKRW ?? 1200000)),
    styleNote: params.styleNote?.trim() || '',
    prepItems: [
      {
        id: createId('prep'),
        category: 'flight',
        title: `${params.destination.trim()} 왕복 항공권`,
        provider: '특가 비교 중',
        estimatedKRW: isIntl ? 380000 : 140000,
        status: 'searching',
        dealNote: '화·수 출발 편이 주말 대비 15~25% 저렴한 편',
      },
      {
        id: createId('prep'),
        category: 'stay',
        title: `${params.destination.trim()} 핵심 역세권 숙소`,
        provider: '후보 탐색',
        estimatedKRW: isIntl ? 480000 : 260000,
        status: 'searching',
        dealNote: '무료 취소 옵션으로 먼저 선점 후 특가 재검색 추천',
      },
    ],
    itinerary: buildEmptyItinerary(params.startDate, params.endDate),
    expenses: [],
    packingList: createDefaultPackingList(isIntl),
    postTripTasks: createDefaultPostTripTasks(),
    photos: [],
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Rich starter trip so first-time users can immediately experience all 4 stages
 * (Prep → Plan → Live → Wrap-up) and customize or create a new trip in one tap.
 */
export function createSampleTokyoTrip(todayKey: string = formatDateKey()): Trip {
  const startDate = addDays(todayKey, 14);
  const endDate = addDays(todayKey, 17);
  const dates = getTripDates(startDate, endDate);
  const now = new Date().toISOString();

  return {
    id: 'trip_sample_tokyo',
    title: '도쿄 3박 4일 미식·감성 여행',
    destination: '도쿄',
    country: '일본',
    startDate,
    endDate,
    stage: 'prep',
    companions: ['나', '민지'],
    currency: 'JPY',
    exchangeRateToKRW: 9.3,
    totalBudgetKRW: 1600000,
    styleNote: '현지 맛집 + 감성 카페 + 시부야/다이칸야마 산책 위주',
    prepItems: [
      {
        id: 'prep_flight_1',
        category: 'flight',
        title: '인천 ↔ 나리타 직항 왕복 (오전 출발)',
        provider: '진에어 · 에어프레미아 비교',
        estimatedKRW: 360000,
        dealPriceKRW: 289000,
        isHotDeal: true,
        dealNote: '특가 기준 28~31만원대 (위탁수하물 포함 여부 체크)',
        status: 'watching',
      },
      {
        id: 'prep_stay_1',
        category: 'stay',
        title: '시부야/신주쿠 역 도보 5분 비즈니스 호텔 3박',
        provider: '아고다 · 트립닷컴',
        estimatedKRW: 540000,
        dealPriceKRW: 455000,
        isHotDeal: true,
        dealNote: '카드사 12% 쿠폰 + 무료 취소 조건 선점 추천',
        status: 'searching',
      },
      {
        id: 'prep_pass_1',
        category: 'pass',
        title: '나리타 익스프레스(N’EX) + 애플페이 스이카',
        provider: 'JR East',
        estimatedKRW: 65000,
        status: 'booked',
        actualKRW: 62000,
        memo: '아이폰 지갑에서 스이카 미리 충전 완료',
      },
      {
        id: 'prep_sim_1',
        category: 'sim',
        title: '일본 4일 무제한 eSIM',
        provider: '도시락eSIM',
        estimatedKRW: 14000,
        actualKRW: 12900,
        status: 'booked',
      },
    ],
    dealBriefing: {
      summary:
        '도쿄 3박 4일은 출발 3~5주 전 화·수요일 항공 특가와 무료취소 숙소 선점이 핵심이에요. 2인 기준 1인당 75~85만원 선에서 알차게 다녀올 수 있습니다.',
      flightRange: '왕복 26만 ~ 38만원 (LCC 특가 25~29만원대)',
      stayRange: '1박 14만 ~ 20만원 (2인 1실 기준, 신주쿠·시부야·긴자)',
      dailyFoodBudget: '1일 1인 6,000 ~ 9,000엔 (약 5.5만 ~ 8.5만원)',
      recommendedAreas: [
        {
          name: '시부야 · 에비스',
          vibe: '트렌디 · 카페 · 쇼핑 중심',
          avgNightKRW: '17~23만원',
          pros: '나리타 익스프레스 직통, 다이칸야마·하라주쿠 도보 이동',
          cons: '인기 시즌 객실 가격 상승 빠름',
        },
        {
          name: '긴자 · 도쿄역',
          vibe: '깔끔 · 미식 · 조용한 치안',
          avgNightKRW: '18~25만원',
          pros: '공항 리무진 편리, 신축 비즈니스 호텔 다수',
          cons: '밤늦은 유흥·이자카야는 상대적으로 적음',
        },
        {
          name: '우에노 · 아사쿠사',
          vibe: '가성비 · 나리타 공항 직통',
          avgNightKRW: '11~15만원',
          pros: '스카이라이너 41분 직통, 숙소비 30% 절약',
          cons: '시부야·신주쿠 이동 시 지하철 25~30분',
        },
      ],
      bestTimingTips: [
        '항공권은 화/수 오전 출발 편이 금/토 출발 대비 평균 18% 저렴합니다.',
        '숙소는 먼저 무료 취소로 잡아두고 출발 2주 전 땡처리 특가로 갈아타세요.',
        '시부야 스카이 노을 타임(16:30~17:30)은 4주 전 0시 오픈 즉시 예약 필수!',
      ],
      moneySavingTips: [
        '트래블로그/트래블월렛 카드로 엔화 환전 수수료 0원 + 애플페이 스이카 충전',
        '드럭스토어·돈키호테 5,500엔 이상 면세(여권 원본 지참) + 추가 5~7% 쿠폰 활용',
        '나리타 공항 ↔ 도심은 리무진/스카이라이너 온라인 사전 예매가 현장보다 15% 저렴',
      ],
      updatedAt: now,
      isDemo: true,
    },
    itinerary: [
      {
        dayNumber: 1,
        date: dates[0],
        theme: '도쿄 도착 & 시부야 야경',
        items: [
          {
            id: 'it_1_1',
            time: '12:30',
            title: '나리타 공항 도착 → 도심 이동',
            location: '나리타 T1 → 시부야',
            category: 'transit',
            estimatedKRW: 31000,
            notes: '스카이라이너 또는 N’EX 탑승',
          },
          {
            id: 'it_1_2',
            time: '15:00',
            title: '호텔 체크인 & 짐 정리',
            location: '시부야 역 인근',
            category: 'stay',
          },
          {
            id: 'it_1_3',
            time: '17:00',
            title: '시부야 스카이 선셋 감상',
            location: 'Shibuya Scramble Square',
            category: 'spot',
            estimatedKRW: 24000,
            bookingNeeded: true,
            booked: false,
            notes: '4주 전 온라인 사전 예매 필수',
          },
          {
            id: 'it_1_4',
            time: '19:30',
            title: '시부야 골목 이자카야 & 야키토리',
            location: '시부야 논베이 요코초',
            category: 'food',
            estimatedKRW: 45000,
          },
        ],
      },
      {
        dayNumber: 2,
        date: dates[1] ?? addDays(startDate, 1),
        theme: '다이칸야마 · 나카메구로 감성 산책',
        items: [
          {
            id: 'it_2_1',
            time: '10:00',
            title: '츠타야 서점 & 모닝 커피',
            location: '다이칸야마 T-SITE',
            category: 'cafe',
            estimatedKRW: 12000,
          },
          {
            id: 'it_2_2',
            time: '12:30',
            title: '나카메구로 수제 피자 / 소바 런치',
            location: '메구로 강변',
            category: 'food',
            estimatedKRW: 28000,
          },
          {
            id: 'it_2_3',
            time: '15:00',
            title: '스타벅스 리저브 로스터리 & 편집숍 구경',
            location: '나카메구로',
            category: 'shopping',
            estimatedKRW: 35000,
          },
        ],
      },
      {
        dayNumber: 3,
        date: dates[2] ?? addDays(startDate, 2),
        theme: '아사쿠사 · 긴자 미식 & 쇼핑',
        items: [
          {
            id: 'it_3_1',
            time: '09:30',
            title: '센소지 아침 산책 (인파 피하기)',
            location: '아사쿠사',
            category: 'spot',
          },
          {
            id: 'it_3_2',
            time: '13:00',
            title: '긴자 스시 런치 & 디저트 카페',
            location: '긴자 6초메',
            category: 'food',
            estimatedKRW: 55000,
            bookingNeeded: true,
          },
          {
            id: 'it_3_3',
            time: '17:00',
            title: '긴자 로프트 · 돈키호테 면세 쇼핑',
            location: '긴자',
            category: 'shopping',
            estimatedKRW: 90000,
          },
        ],
      },
      {
        dayNumber: 4,
        date: dates[3] ?? endDate,
        theme: '마지막 브런치 & 귀국',
        items: [
          {
            id: 'it_4_1',
            time: '10:00',
            title: '호텔 체크아웃 & 코인락커 짐 보관',
            location: '도쿄역',
            category: 'stay',
          },
          {
            id: 'it_4_2',
            time: '11:00',
            title: '도쿄역 라멘 스트리트 & 기념품 구매',
            location: '도쿄역 이치방가이',
            category: 'food',
            estimatedKRW: 22000,
          },
          {
            id: 'it_4_3',
            time: '14:00',
            title: '공항 이동 및 출국 수속',
            location: '나리타 공항',
            category: 'flight',
          },
        ],
      },
    ],
    expenses: [
      {
        id: 'exp_sample_1',
        date: dates[0],
        dayNumber: 1,
        time: '13:10',
        title: '스카이라이너 왕복 티켓 (2인)',
        category: 'transit',
        amountOriginal: 6200,
        currency: 'JPY',
        amountKRW: 57660,
        paidBy: '나',
        splitAmong: ['나', '민지'],
        paymentMethod: 'card',
        createdAt: now,
      },
      {
        id: 'exp_sample_2',
        date: dates[0],
        dayNumber: 1,
        time: '19:40',
        title: '시부야 야키토리 이자카야',
        category: 'food',
        amountOriginal: 8400,
        currency: 'JPY',
        amountKRW: 78120,
        paidBy: '민지',
        splitAmong: ['나', '민지'],
        paymentMethod: 'card',
        createdAt: now,
      },
    ],
    packingList: createDefaultPackingList(true).map((item, idx) =>
      idx < 2 ? { ...item, packed: true } : item
    ),
    postTripTasks: createDefaultPostTripTasks(),
    photos: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function buildDealSearchLinks(destination: string): Array<{
  label: string;
  sub: string;
  url: string;
}> {
  const q = encodeURIComponent(destination.trim() || '도쿄');
  return [
    {
      label: '구글 항공편',
      sub: '최저가 달력',
      url: `https://www.google.com/travel/flights?q=Flights+to+${q}`,
    },
    {
      label: '스카이스캐너',
      sub: '항공권 특가',
      url: `https://www.skyscanner.co.kr/transport/flights/kr/?q=${q}`,
    },
    {
      label: '아고다',
      sub: '숙소 특가',
      url: `https://www.agoda.com/ko-kr/search?text=${q}`,
    },
    {
      label: '클룩',
      sub: '패스·티켓',
      url: `https://www.klook.com/ko/search/result/?query=${q}`,
    },
  ];
}
