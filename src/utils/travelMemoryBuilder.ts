import { TravelMemoryState, Trip } from '../types';
import { computeBudgetSummary, formatKRW } from './currency';
import { getDDayLabel, getTripNightsAndDays } from './date';
import { computeSettlement } from './settlement';
import {
  BUDGET_TIER_LABELS,
  INTEREST_LABELS,
  PACE_LABELS,
  PREP_CATEGORY_LABELS,
  STAGE_LABELS,
} from './tripDefaults';

export function getActiveTrip(state: TravelMemoryState): Trip | undefined {
  return state.trips.find((t) => t.id === state.activeTripId) ?? state.trips[0];
}

export function buildTravelMemoryContext(state: TravelMemoryState): string {
  const { profile, travelMemories } = state;
  const trip = getActiveTrip(state);

  const interestsText =
    profile.interests.map((i) => INTEREST_LABELS[i]).join(', ') || '미설정';

  const lines: string[] = [
    '=== TripMemory 사용자 여행 프로필 ===',
    `- 닉네임: ${profile.nickname || '여행자'}`,
    `- 여행 페이스: ${PACE_LABELS[profile.pace]}`,
    `- 예산 성향: ${BUDGET_TIER_LABELS[profile.budgetTier]}`,
    `- 관심사: ${interestsText}`,
    ...(profile.accommodationPref ? [`- 숙소 취향: ${profile.accommodationPref}`] : []),
    ...(profile.dietaryAndNotes ? [`- 식이/기피/특이사항: ${profile.dietaryAndNotes}`] : []),
  ];

  if (travelMemories.length > 0) {
    lines.push('', '[대화에서 기억해 둔 여행 취향·사실]');
    for (const m of travelMemories.slice(0, 15)) {
      lines.push(`- ${m.fact}`);
    }
  }

  if (trip) {
    const dur = getTripNightsAndDays(trip.startDate, trip.endDate);
    const dday = getDDayLabel(trip.startDate, trip.endDate);
    const budget = computeBudgetSummary(trip.expenses, trip.totalBudgetKRW);
    const packedCount = trip.packingList.filter((p) => p.packed).length;
    const bookedPrep = trip.prepItems.filter((p) => p.status === 'booked').length;
    const donePost = trip.postTripTasks.filter((t) => t.done).length;

    lines.push(
      '',
      '=== 현재 선택된 여행 ===',
      `- 여행명: ${trip.title} (${trip.destination}, ${trip.country})`,
      `- 기간: ${trip.startDate} ~ ${trip.endDate} (${dur.label}, ${dday})`,
      `- 현재 단계: ${STAGE_LABELS[trip.stage]}`,
      `- 동행: ${trip.companions.join(', ')} (${trip.companions.length}명)`,
      `- 통화/환율: ${trip.currency} (1 ${trip.currency} = ${trip.exchangeRateToKRW}원)`,
      `- 총 예산: ${formatKRW(trip.totalBudgetKRW)} | 현재 지출: ${formatKRW(budget.totalSpentKRW)} (잔액 ${formatKRW(budget.remainingKRW)})`,
      ...(trip.styleNote ? [`- 이번 여행 메모: ${trip.styleNote}`] : []),
      `- 준비 예약 현황: ${bookedPrep}/${trip.prepItems.length}건 확정`,
      `- 준비물 체크: ${packedCount}/${trip.packingList.length}개 챙김`,
      `- 여행 후 정리: ${donePost}/${trip.postTripTasks.length}개 완료 | 사진 ${trip.photos.length}장`
    );

    if (trip.prepItems.length > 0) {
      lines.push(
        '  준비 항목: ' +
          trip.prepItems
            .slice(0, 8)
            .map(
              (p) =>
                `[${PREP_CATEGORY_LABELS[p.category]}] ${p.title}(${p.status}, ${formatKRW(
                  p.actualKRW ?? p.dealPriceKRW ?? p.estimatedKRW
                )})`
            )
            .join(' / ')
      );
    }

    if (trip.itinerary.length > 0) {
      const planSummary = trip.itinerary
        .map(
          (d) =>
            `Day${d.dayNumber}(${d.theme}): ${
              d.items.length > 0
                ? d.items
                    .slice(0, 4)
                    .map((it) => `${it.time} ${it.title}`)
                    .join(', ')
                : '미정'
            }`
        )
        .join(' | ');
      lines.push(`  일자별 일정: ${planSummary}`);
    }

    if (trip.companions.length > 1 && trip.expenses.length > 0) {
      const settle = computeSettlement(trip.expenses, trip.companions);
      if (settle.transfers.length > 0) {
        lines.push(
          '  정산 요약: ' +
            settle.transfers
              .map((t) => `${t.from}→${t.to} ${formatKRW(t.amountKRW)}`)
              .join(', ')
        );
      }
    }
  }

  return lines.join('\n');
}
