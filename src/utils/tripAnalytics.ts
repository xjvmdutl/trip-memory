import { ItineraryItem, Trip } from '../types';
import { computeBudgetSummary, formatKRW } from './currency';
import { formatDateKey, getTripDates, getTripNightsAndDays, parseDateKey } from './date';
import { computeSettlement, SettlementTransfer } from './settlement';
import { EXPENSE_CATEGORY_LABELS } from './tripDefaults';

export interface DailyBudgetPace {
  todaySpentKRW: number;
  remainingDays: number;
  dailyAllowanceKRW: number;
  totalPrepPlannedKRW: number;
  totalItineraryPlannedKRW: number;
  projectedTotalKRW: number;
  projectedOverBudget: boolean;
}

/**
 * Computes live daily burn rate & remaining daily allowance during a trip,
 * plus pre-trip total projected spend (prep + planned itinerary) vs budget.
 */
export function computeTripBudgetIntelligence(
  trip: Trip,
  todayKey: string = formatDateKey()
): DailyBudgetPace {
  const budget = computeBudgetSummary(trip.expenses, trip.totalBudgetKRW);
  const todaySpentKRW = trip.expenses
    .filter((e) => e.date === todayKey)
    .reduce((sum, e) => sum + (e.amountKRW || 0), 0);

  const tripDates = getTripDates(trip.startDate, trip.endDate);
  const todayMs = parseDateKey(todayKey).getTime();
  const startMs = parseDateKey(trip.startDate).getTime();
  const endMs = parseDateKey(trip.endDate).getTime();
  const msPerDay = 1000 * 60 * 60 * 24;

  let remainingDays = tripDates.length;
  if (todayMs >= startMs && todayMs <= endMs) {
    remainingDays = Math.max(1, Math.round((endMs - todayMs) / msPerDay) + 1);
  } else if (todayMs > endMs) {
    remainingDays = 1;
  }

  const dailyAllowanceKRW =
    budget.remainingKRW > 0 ? Math.round(budget.remainingKRW / remainingDays) : 0;

  const totalPrepPlannedKRW = trip.prepItems.reduce(
    (sum, p) => sum + (p.actualKRW ?? p.dealPriceKRW ?? p.estimatedKRW ?? 0),
    0
  );
  const totalItineraryPlannedKRW = trip.itinerary.reduce(
    (sum, day) => sum + day.items.reduce((s, it) => s + (it.estimatedKRW ?? 0), 0),
    0
  );
  const projectedTotalKRW = totalPrepPlannedKRW + totalItineraryPlannedKRW;
  const projectedOverBudget =
    trip.totalBudgetKRW > 0 && projectedTotalKRW > trip.totalBudgetKRW;

  return {
    todaySpentKRW,
    remainingDays,
    dailyAllowanceKRW,
    totalPrepPlannedKRW,
    totalItineraryPlannedKRW,
    projectedTotalKRW,
    projectedOverBudget,
  };
}

export interface UnbookedItemRef {
  dayNumber: number;
  date: string;
  item: ItineraryItem;
}

export function getUnbookedItineraryItems(trip: Trip): UnbookedItemRef[] {
  const list: UnbookedItemRef[] = [];
  for (const day of trip.itinerary) {
    for (const item of day.items) {
      if (item.bookingNeeded && !item.booked) {
        list.push({ dayNumber: day.dayNumber, date: day.date, item });
      }
    }
  }
  return list;
}

export function getTransferKey(transfer: SettlementTransfer): string {
  return `${transfer.from}->${transfer.to}`;
}

/**
 * Exports a clean, Notion/memo-ready Markdown summary of the entire trip:
 * overview, budget & category summary, settlement transfers, itinerary, and wrap-up notes.
 */
export function buildFullTripExportText(trip: Trip): string {
  const dur = getTripNightsAndDays(trip.startDate, trip.endDate);
  const budget = computeBudgetSummary(trip.expenses, trip.totalBudgetKRW);
  const settlement = computeSettlement(trip.expenses, trip.companions);
  const perPerson = Math.round(budget.totalSpentKRW / Math.max(1, trip.companions.length));

  const lines: string[] = [
    `# ✈️ ${trip.title}`,
    `- 여행지: ${trip.destination} (${trip.country})`,
    `- 기간: ${trip.startDate} ~ ${trip.endDate} (${dur.label})`,
    `- 동행: ${trip.companions.join(', ')} (${trip.companions.length}명)`,
    `- 총 지출: ${formatKRW(budget.totalSpentKRW)} (1인 평균 ${formatKRW(perPerson)} / 예산 ${formatKRW(trip.totalBudgetKRW)})`,
    '',
    '## 💸 정산 요약',
    ...(settlement.transfers.length > 0
      ? settlement.transfers.map((t) => `- ${t.from} → ${t.to}: ${formatKRW(t.amountKRW)}`)
      : ['- 추가 송금 없음']),
    '',
    '## 📊 카테고리별 지출',
    ...Object.entries(budget.byCategory)
      .filter(([, amt]) => amt > 0)
      .sort((a, b) => b[1] - a[1])
      .map(
        ([cat, amt]) =>
          `- ${EXPENSE_CATEGORY_LABELS[cat as keyof typeof EXPENSE_CATEGORY_LABELS]}: ${formatKRW(amt)}`
      ),
    '',
    '## 🗓️ 일자별 일정',
    ...trip.itinerary.flatMap((day) => [
      `### Day ${day.dayNumber} (${day.date}) · ${day.theme}`,
      ...(day.items.length > 0
        ? day.items.map(
            (it) =>
              `- ${it.time} ${it.title}${it.location ? ` (${it.location})` : ''}${
                it.estimatedKRW ? ` · ${formatKRW(it.estimatedKRW)}` : ''
              }`
          )
        : ['- (등록된 일정 없음)']),
    ]),
  ];

  if (trip.wrapUpReport) {
    lines.push(
      '',
      '## 📝 여행 회고',
      `**${trip.wrapUpReport.headline}**`,
      trip.wrapUpReport.summary,
      ...trip.wrapUpReport.highlights.map((h) => `- ${h}`),
      `- 지출 인사이트: ${trip.wrapUpReport.spendingInsight}`,
      `- 다음 여행 팁: ${trip.wrapUpReport.nextTripTip}`
    );
  }

  return lines.join('\n');
}
