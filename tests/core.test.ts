import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBudgetSummary,
  convertToKRW,
  formatCurrency,
  formatKRW,
  getCurrencyPreset,
} from '../src/utils/currency';
import { computeSettlement } from '../src/utils/settlement';
import { addDays, getDDayLabel, getTripDates, getTripNightsAndDays } from '../src/utils/date';
import { extractJsonObject } from '../src/utils/jsonParser';
import { BUILT_IN_PERSONAS, getPersonaById } from '../src/personas/builtInPersonas';
import { createNewTrip, createSampleTokyoTrip } from '../src/utils/tripDefaults';
import { buildTravelMemoryContext } from '../src/utils/travelMemoryBuilder';
import {
  buildChatHistory,
  buildTravelCheckIn,
  cleanTextForSpeech,
  parseTravelReply,
  TRAVEL_META_MARKER,
  visibleStreamText,
} from '../src/utils/travelChat';
import type { ChatMessage, ExpenseEntry, TravelMemoryState } from '../src/types';
import {
  formatRateTimestamp,
  invertKRWRates,
  isRateCacheStale,
  roundExchangeRate,
} from '../src/services/exchange/exchangeRateService';
import {
  buildGoogleMapsDayRouteUrl,
  buildMapSearchUrl,
  buildPlaceQuery,
  isDomesticTrip,
} from '../src/utils/mapLinks';
import {
  buildDemoDestinationRecommendations,
  buildDemoPhotoDiaryCaption,
  buildDemoPlanBForDay,
} from '../src/services/ai/demoFallback';
import {
  buildFullTripExportText,
  computeTripBudgetIntelligence,
  getTransferKey,
  getUnbookedItineraryItems,
} from '../src/utils/tripAnalytics';

test('currency conversion and formatting handle KRW and foreign currencies cleanly', () => {
  assert.equal(convertToKRW(1000, 9.3), 9300);
  assert.equal(convertToKRW(-50, 9.3), 0);
  assert.equal(formatKRW(1250000), '1,250,000원');
  assert.equal(formatCurrency(1800, 'JPY'), '¥1,800');
  assert.equal(formatCurrency(12.5, 'USD'), '$12.50');
  assert.equal(getCurrencyPreset('jpy').symbol, '¥');
});

test('computeBudgetSummary aggregates category spending and detects budget overrun', () => {
  const expenses: ExpenseEntry[] = [
    {
      id: 'e1',
      date: '2026-12-30',
      title: '라멘',
      category: 'food',
      amountOriginal: 2000,
      currency: 'JPY',
      amountKRW: 18600,
      paidBy: '나',
      splitAmong: ['나', '민지'],
      paymentMethod: 'card',
      createdAt: '',
    },
    {
      id: 'e2',
      date: '2026-12-30',
      title: '돈키호테',
      category: 'shopping',
      amountOriginal: 12000,
      currency: 'JPY',
      amountKRW: 111600,
      paidBy: '민지',
      splitAmong: ['나', '민지'],
      paymentMethod: 'card',
      createdAt: '',
    },
  ];

  const under = computeBudgetSummary(expenses, 200000);
  assert.equal(under.totalSpentKRW, 130200);
  assert.equal(under.remainingKRW, 69800);
  assert.equal(under.overBudget, false);
  assert.equal(under.byCategory.food, 18600);
  assert.equal(under.byCategory.shopping, 111600);

  const over = computeBudgetSummary(expenses, 100000);
  assert.equal(over.overBudget, true);
  assert.equal(over.remainingKRW, -30200);
});

test('computeSettlement computes fair split and minimal transfers across 3 companions', () => {
  const expenses: ExpenseEntry[] = [
    {
      id: 'e1',
      date: '2026-12-30',
      title: '호텔',
      category: 'stay',
      amountOriginal: 300000,
      currency: 'KRW',
      amountKRW: 300000,
      paidBy: '나',
      splitAmong: ['나', '민지', '철수'],
      paymentMethod: 'card',
      createdAt: '',
    },
    {
      id: 'e2',
      date: '2026-12-30',
      title: '저녁 식사',
      category: 'food',
      amountOriginal: 90000,
      currency: 'KRW',
      amountKRW: 90000,
      paidBy: '민지',
      splitAmong: ['나', '민지', '철수'],
      paymentMethod: 'card',
      createdAt: '',
    },
  ];

  // Total 390,000 => 130,000 each
  // 나 paid 300k (+170k), 민지 paid 90k (-40k), 철수 paid 0 (-130k)
  const result = computeSettlement(expenses, ['나', '민지', '철수']);
  assert.equal(result.totalKRW, 390000);
  assert.equal(result.transfers.length, 2);

  const fromChulsoo = result.transfers.find((t) => t.from === '철수');
  const fromMinji = result.transfers.find((t) => t.from === '민지');
  assert.equal(fromChulsoo?.to, '나');
  assert.equal(fromChulsoo?.amountKRW, 130000);
  assert.equal(fromMinji?.to, '나');
  assert.equal(fromMinji?.amountKRW, 40000);
});

test('date helpers compute trip range, nights/days, and D-day accurately', () => {
  const dates = getTripDates('2026-12-30', '2027-01-02');
  assert.equal(dates.length, 4);
  assert.equal(dates[0], '2026-12-30');
  assert.equal(dates[3], '2027-01-02');

  const dur = getTripNightsAndDays('2026-12-30', '2027-01-02');
  assert.equal(dur.nights, 3);
  assert.equal(dur.days, 4);
  assert.equal(dur.label, '3박 4일');

  assert.equal(getDDayLabel('2026-12-30', '2027-01-02', '2026-12-23'), 'D-7');
  assert.equal(getDDayLabel('2026-12-30', '2027-01-02', '2026-12-31'), 'DAY 2');
  assert.equal(getDDayLabel('2026-12-30', '2027-01-02', '2027-01-05'), '완료 +3일');
  assert.equal(addDays('2026-12-30', 2), '2027-01-01');
});

test('extractJsonObject parses plain JSON, fenced JSON, and inline JSON', () => {
  const fenced = '특가 분석:\n```json\n{"flightRange": "28~36만원", "estimatedKRW": 300000}\n```';
  const parsed = extractJsonObject<{ flightRange: string; estimatedKRW: number }>(fenced);
  assert.deepEqual(parsed, { flightRange: '28~36만원', estimatedKRW: 300000 });

  const inline = '결과 {"headline":"도쿄 완주"} 끝';
  assert.deepEqual(extractJsonObject<{ headline: string }>(inline), { headline: '도쿄 완주' });
});

test('buildTravelMemoryContext includes profile style, active trip, and learned memories', () => {
  const trip = createSampleTokyoTrip('2026-12-23');
  const state: TravelMemoryState = {
    profile: {
      nickname: '준호',
      homeCurrency: 'KRW',
      pace: 'relaxed',
      budgetTier: 'moderate',
      interests: ['food', 'photo'],
      accommodationPref: '시부야 역세권',
      dietaryAndNotes: '고수 못 먹음',
    },
    selectedPersonaId: 'pro_j',
    customPersonas: [],
    trips: [trip],
    activeTripId: trip.id,
    chatMessages: [],
    travelMemories: [{ id: 'm1', fact: '창가 좌석 선호', createdAt: '2026-12-23' }],
  };

  const ctx = buildTravelMemoryContext(state);
  assert.ok(ctx.includes('준호'));
  assert.ok(ctx.includes('여유롭게'));
  assert.ok(ctx.includes('고수 못 먹음'));
  assert.ok(ctx.includes('창가 좌석 선호'));
  assert.ok(ctx.includes('도쿄'));
});

test('parseTravelReply extracts valid travel actions and ignores malformed ones', () => {
  const raw = `기록해뒀어요!\n${TRAVEL_META_MARKER}${JSON.stringify({
    actions: [
      { type: 'log_expense', title: '이치란 라멘', category: 'food', amountOriginal: 1800, currency: 'JPY' },
      { type: 'add_packing', name: '보조배터리', category: 'electronics', essential: true },
      { type: 'add_itinerary', dayNumber: 2, time: '18:00', title: '시부야 스카이', category: 'spot', estimatedKRW: 24000 },
      { type: 'add_prep', category: 'sim', title: '일본 eSIM', estimatedKRW: 12000 },
      { type: 'remember', fact: '새벽 비행기 싫어함' },
      { type: 'log_expense', title: 'invalid', amountOriginal: -10 },
      { type: 'unknown' },
    ],
    suggestions: ['오늘 남은 예산 알려줘', '내일 동선 점검해줘', '고마워', '초과'],
  })}`;

  const parsed = parseTravelReply(raw);
  assert.equal(parsed.text, '기록해뒀어요!');
  assert.equal(parsed.actions.length, 5);
  assert.equal(parsed.suggestions.length, 3);
  assert.equal(parsed.actions[0].type, 'log_expense');
  assert.equal(parsed.actions[4].type, 'remember');
});

test('visibleStreamText hides trailing meta marker even when partially streamed', () => {
  assert.equal(visibleStreamText('안녕하세요'), '안녕하세요');
  assert.equal(visibleStreamText('안녕하세요\n[[TM'), '안녕하세요');
  assert.equal(visibleStreamText('안녕하세요\n[[TM_META]]{"actions"'), '안녕하세요');
});

test('built-in personas, check-in, chat history, and new trip factory work seamlessly', () => {
  assert.ok(BUILT_IN_PERSONAS.length >= 5);
  const p0 = getPersonaById('pro_j');
  const p1 = getPersonaById('deal_hunter');
  assert.equal(p0.name, '플래너 J');

  const newTrip = createNewTrip({
    title: '제주 주말 힐링',
    destination: '제주',
    country: '한국',
    startDate: '2026-12-26',
    endDate: '2026-12-28',
    currency: 'KRW',
    companions: ['나', '지영'],
  });
  assert.equal(newTrip.itinerary.length, 3);
  assert.ok(newTrip.packingList.length >= 5);
  assert.ok(newTrip.postTripTasks.length >= 5);

  const state: TravelMemoryState = {
    profile: {
      nickname: '준호',
      homeCurrency: 'KRW',
      pace: 'balanced',
      budgetTier: 'moderate',
      interests: ['food'],
      accommodationPref: '',
      dietaryAndNotes: '',
    },
    selectedPersonaId: p0.id,
    customPersonas: [],
    trips: [newTrip],
    activeTripId: newTrip.id,
    chatMessages: [],
    travelMemories: [],
  };

  const checkIn = buildTravelCheckIn(state, p0);
  assert.ok(checkIn.text.includes('제주 주말 힐링'));
  assert.equal(checkIn.suggestions.length, 3);

  const msgs: ChatMessage[] = [
    { id: '1', role: 'assistant', content: '안녕', personaId: p0.id, createdAt: '' },
    { id: '2', role: 'user', content: '특가 알려줘', personaId: p0.id, createdAt: '' },
    { id: '3', role: 'assistant', content: '오류', personaId: p0.id, isError: true, createdAt: '' },
    { id: '4', role: 'assistant', content: '화요일 추천!', personaId: p1.id, createdAt: '' },
  ];
  const history = buildChatHistory(msgs, p0, (id) => (id === p1.id ? p1.name : undefined));
  assert.equal(history[0].role, 'user');
  assert.equal(history[history.length - 1].role, 'assistant');
  assert.ok(history.some((t) => t.content.includes('특가헌터 민수')));

  const clean = cleanTextForSpeech('✈️ **도쿄 특가** 확인해봐요!');
  assert.ok(!clean.includes('*') && clean.includes('도쿄 특가'));
});

test('live exchange rate utilities invert KRW rates, round sensibly, and detect staleness', () => {
  const inverted = invertKRWRates({
    JPY: 0.1075, // 1 KRW = 0.1075 JPY => 1 JPY ≈ 9.30 KRW
    USD: 0.0007246, // 1 USD ≈ 1380.1 KRW
    VND: 18.18, // 1 VND ≈ 0.055 KRW
  });
  assert.equal(inverted.KRW, 1);
  assert.ok(inverted.JPY > 9.2 && inverted.JPY < 9.4);
  assert.ok(inverted.USD > 1375 && inverted.USD < 1385);
  assert.ok(inverted.VND > 0.05 && inverted.VND < 0.06);
  assert.equal(roundExchangeRate(9.3456), 9.35);

  assert.equal(isRateCacheStale(undefined), true);
  assert.equal(
    isRateCacheStale({
      ratesToKRW: inverted,
      updatedAt: new Date().toISOString(),
      source: 'test',
    }),
    false
  );
  assert.ok(formatRateTimestamp(new Date().toISOString()).includes('기준'));
});

test('map link utilities build domestic/overseas search URLs and multi-stop Google Maps day routes', () => {
  assert.equal(isDomesticTrip('한국', 'KRW'), true);
  assert.equal(isDomesticTrip('일본', 'JPY'), false);

  const q = buildPlaceQuery('도쿄', '시부야 스카이', '시부야');
  assert.ok(q.includes('도쿄') && q.includes('시부야 스카이'));

  const gUrl = buildMapSearchUrl('google', q);
  assert.ok(gUrl.startsWith('https://www.google.com/maps/search/?api=1&query='));
  assert.ok(buildMapSearchUrl('naver', '제주 성산일출봉').startsWith('https://map.naver.com/p/search/'));
  assert.ok(buildMapSearchUrl('kakao', '제주 성산일출봉').startsWith('https://map.kakao.com/link/search/'));

  const routeUrl = buildGoogleMapsDayRouteUrl('도쿄', [
    { title: '츠타야 서점', location: '다이칸야마' },
    { title: '스타벅스 리저브', location: '나카메구로' },
    { title: '시부야 스카이', location: '시부야' },
  ]);
  if (!routeUrl) throw new Error('expected routeUrl');
  assert.ok(routeUrl.startsWith('https://www.google.com/maps/dir/?api=1'));
  assert.ok(routeUrl.includes('waypoints='));
});

test('destination recommender returns 3 tailored destinations matching budget and vibe', () => {
  const budgetShort = buildDemoDestinationRecommendations({
    days: 3,
    budgetKRW: 700000,
    vibe: 'budget_deal',
  });
  assert.equal(budgetShort.length, 3);
  assert.ok(budgetShort.some((d) => d.destination === '제주' || d.destination === '후쿠오카'));

  const longRelax = buildDemoDestinationRecommendations({
    days: 6,
    budgetKRW: 2000000,
    vibe: 'relax',
  });
  assert.equal(longRelax.length, 3);
  assert.ok(longRelax.every((d) => d.estimatedTotalKRW > 0 && d.reason.length > 0));
});

test('trip analytics computes daily pace, projected budget, unbooked reservations, and full export', () => {
  const trip = createSampleTokyoTrip('2026-12-23');
  const intel = computeTripBudgetIntelligence(trip, trip.startDate);
  assert.equal(intel.remainingDays, 4);
  assert.ok(intel.todaySpentKRW > 0);
  assert.ok(intel.dailyAllowanceKRW > 0);
  assert.ok(intel.projectedTotalKRW > intel.totalPrepPlannedKRW);

  const unbooked = getUnbookedItineraryItems(trip);
  assert.ok(unbooked.length >= 1);
  assert.equal(unbooked[0].item.bookingNeeded, true);

  const planB = buildDemoPlanBForDay({ trip, day: trip.itinerary[0], reason: '비 오는 날' });
  assert.ok(planB.items.length >= 3);

  const caption = buildDemoPhotoDiaryCaption(trip);
  assert.ok(caption.includes('도쿄'));

  const exported = buildFullTripExportText(trip);
  assert.ok(exported.includes(trip.title));
  assert.ok(exported.includes('정산 요약'));
  assert.ok(exported.includes('일자별 일정'));
  assert.equal(getTransferKey({ from: '민지', to: '나', amountKRW: 10000 }), '민지->나');
});
