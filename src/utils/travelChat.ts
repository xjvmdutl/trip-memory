import {
  ChatMessage,
  ExpenseCategory,
  ItineraryCategory,
  PackingCategory,
  PrepCategory,
  TravelMemoryState,
  TravelPersona,
} from '../types';
import { computeBudgetSummary, formatKRW } from './currency';
import { formatDateKey, getDDayLabel } from './date';
import { getActiveTrip } from './travelMemoryBuilder';

/** Marker the model appends before its machine-readable meta JSON. */
export const TRAVEL_META_MARKER = '[[TM_META]]';

export type TravelChatAction =
  | {
      type: 'log_expense';
      title: string;
      category: ExpenseCategory;
      amountOriginal: number;
      currency?: string;
      paidBy?: string;
    }
  | {
      type: 'add_packing';
      name: string;
      category: PackingCategory;
      essential?: boolean;
    }
  | {
      type: 'add_itinerary';
      dayNumber: number;
      time: string;
      title: string;
      location?: string;
      category: ItineraryCategory;
      estimatedKRW?: number;
    }
  | {
      type: 'add_prep';
      category: PrepCategory;
      title: string;
      estimatedKRW: number;
      dealNote?: string;
    }
  | {
      type: 'remember';
      fact: string;
    };

export interface ParsedTravelReply {
  text: string;
  actions: TravelChatAction[];
  suggestions: string[];
}

const EXPENSE_CATS: ExpenseCategory[] = [
  'food',
  'transit',
  'stay',
  'shopping',
  'activity',
  'flight',
  'etc',
];
const PACKING_CATS: PackingCategory[] = [
  'docs',
  'clothes',
  'electronics',
  'toiletries',
  'medicine',
  'etc',
];
const ITINERARY_CATS: ItineraryCategory[] = [
  'spot',
  'food',
  'cafe',
  'transit',
  'stay',
  'shopping',
  'flight',
];
const PREP_CATS: PrepCategory[] = ['flight', 'stay', 'pass', 'sim', 'insurance', 'etc'];

function safePositiveNumber(v: unknown, max = 50_000_000): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0;
}

function sanitizeAction(raw: unknown): TravelChatAction | null {
  if (!raw || typeof raw !== 'object') return null;
  const a = raw as Record<string, unknown>;

  switch (a.type) {
    case 'log_expense': {
      const title = String(a.title ?? '').trim().slice(0, 50);
      const amountOriginal = safePositiveNumber(a.amountOriginal ?? a.amount);
      if (!title || amountOriginal <= 0) return null;
      const category = EXPENSE_CATS.includes(a.category as ExpenseCategory)
        ? (a.category as ExpenseCategory)
        : 'etc';
      const currency = a.currency ? String(a.currency).trim().toUpperCase().slice(0, 6) : undefined;
      const paidBy = a.paidBy ? String(a.paidBy).trim().slice(0, 20) : undefined;
      return { type: 'log_expense', title, category, amountOriginal, currency, paidBy };
    }
    case 'add_packing': {
      const name = String(a.name ?? '').trim().slice(0, 50);
      if (!name) return null;
      const category = PACKING_CATS.includes(a.category as PackingCategory)
        ? (a.category as PackingCategory)
        : 'etc';
      return {
        type: 'add_packing',
        name,
        category,
        essential: a.essential === true,
      };
    }
    case 'add_itinerary': {
      const title = String(a.title ?? '').trim().slice(0, 50);
      const dayNumber = Math.max(1, Math.min(30, Math.round(Number(a.dayNumber) || 1)));
      if (!title) return null;
      const time = String(a.time ?? '12:00').trim().slice(0, 10) || '12:00';
      const category = ITINERARY_CATS.includes(a.category as ItineraryCategory)
        ? (a.category as ItineraryCategory)
        : 'spot';
      const location = a.location ? String(a.location).trim().slice(0, 50) : undefined;
      const estimatedKRW = safePositiveNumber(a.estimatedKRW);
      return {
        type: 'add_itinerary',
        dayNumber,
        time,
        title,
        location,
        category,
        estimatedKRW: estimatedKRW > 0 ? Math.round(estimatedKRW) : undefined,
      };
    }
    case 'add_prep': {
      const title = String(a.title ?? '').trim().slice(0, 60);
      if (!title) return null;
      const category = PREP_CATS.includes(a.category as PrepCategory)
        ? (a.category as PrepCategory)
        : 'etc';
      const estimatedKRW = Math.round(safePositiveNumber(a.estimatedKRW));
      const dealNote = a.dealNote ? String(a.dealNote).trim().slice(0, 100) : undefined;
      return { type: 'add_prep', category, title, estimatedKRW, dealNote };
    }
    case 'remember': {
      const fact = String(a.fact ?? '').trim().slice(0, 120);
      return fact ? { type: 'remember', fact } : null;
    }
    default:
      return null;
  }
}

export function parseTravelReply(raw: string): ParsedTravelReply {
  const idx = raw.indexOf(TRAVEL_META_MARKER);
  if (idx === -1) {
    return { text: raw.trim(), actions: [], suggestions: [] };
  }

  const text = raw.slice(0, idx).trim();
  const metaRaw = raw
    .slice(idx + TRAVEL_META_MARKER.length)
    .replace(/```(?:json)?/gi, '')
    .trim();

  let meta: { actions?: unknown; suggestions?: unknown } = {};
  const start = metaRaw.indexOf('{');
  const end = metaRaw.lastIndexOf('}');
  if (start !== -1 && end > start) {
    try {
      meta = JSON.parse(metaRaw.slice(start, end + 1));
    } catch {
      meta = {};
    }
  }

  const actions = Array.isArray(meta.actions)
    ? meta.actions.map(sanitizeAction).filter((a): a is TravelChatAction => a !== null).slice(0, 6)
    : [];

  const suggestions = Array.isArray(meta.suggestions)
    ? meta.suggestions
        .map((s) => String(s ?? '').trim())
        .filter((s) => s.length > 0 && s.length <= 60)
        .slice(0, 3)
    : [];

  return { text: text || '(응답이 비어 있어요)', actions, suggestions };
}

export function buildTravelActionInstructions(): string {
  return `[대화 규칙]
- 메신저처럼 간결하고 실용적으로 답하세요 (보통 2~5문장, 필요한 경우만 짧은 목록).
- 사용자의 여행 스타일, 예산, 동행, 현재 진행 단계(준비→계획→여행중→완료)를 근거로 구체적으로 답하세요.

[앱 자동 기록/추가 동작]
사용자가 실제로 요청하거나 기록할 내용을 말한 경우에만 아래 액션을 추가하세요:
- 현지 지출/결제 내역이나 영수증 사진을 기록해 달라고 하면 log_expense
- 준비물을 챙길 목록에 넣어 달라고 하면 add_packing
- 특정 날짜(Day N)에 일정/맛집/명소를 넣어 달라고 하면 add_itinerary
- 항공·숙소·패스 등 여행 준비 항목/특가를 후보에 추가해 달라고 하면 add_prep
- 앞으로 계속 기억할 개인 여행 취향(알레르기, 싫어하는 것, 선호 좌석/숙소 등)을 말하면 remember

[사진]
- 영수증 사진: 상호명·총액·통화·카테고리를 읽어 알려주고 지출 기록 요청이면 log_expense 실행
- 여행지/음식/메뉴판 사진: 메뉴 번역·추천·포토 팁을 제공

답변 본문이 끝나면 반드시 마지막 줄에 아래 형식을 그대로 붙이세요(본문에서 이 블록을 언급하지 마세요):
${TRAVEL_META_MARKER}{"actions":[],"suggestions":["사용자가 다음에 보낼 법한 짧은 질문1","질문2","질문3"]}

actions 항목 형식:
{"type":"log_expense","title":"항목명","category":"food|transit|stay|shopping|activity|flight|etc","amountOriginal":숫자,"currency":"JPY","paidBy":"나"}
{"type":"add_packing","name":"준비물","category":"docs|clothes|electronics|toiletries|medicine|etc","essential":true}
{"type":"add_itinerary","dayNumber":1,"time":"14:00","title":"일정명","location":"장소","category":"spot|food|cafe|transit|stay|shopping|flight","estimatedKRW":20000}
{"type":"add_prep","category":"flight|stay|pass|sim|insurance|etc","title":"항목명","estimatedKRW":100000,"dealNote":"특가/팁"}
{"type":"remember","fact":"기억할 취향 한 문장"}`;
}

export function buildChatHistory(
  messages: ChatMessage[],
  activePersona: TravelPersona,
  personaNameById: (id: string) => string | undefined,
  limit = 20
): Array<{ role: 'user' | 'assistant'; content: string }> {
  const turns: Array<{ role: 'user' | 'assistant'; content: string }> = [];

  for (const m of messages.filter((msg) => !msg.isError).slice(-limit)) {
    let content = m.hasImage ? `${m.content}\n(사진을 함께 보냄)` : m.content;
    if (m.role === 'assistant' && m.personaId !== activePersona.id) {
      const name = personaNameById(m.personaId) ?? '다른 메이트';
      content = `(이전 메이트 ${name}의 답변) ${content}`;
    }
    const last = turns[turns.length - 1];
    if (last && last.role === m.role) {
      last.content = `${last.content}\n\n${content}`;
    } else {
      turns.push({ role: m.role, content });
    }
  }

  if (turns.length > 0 && turns[0].role === 'assistant') {
    turns.unshift({ role: 'user', content: '(여행 메이트 채팅에 들어왔어요)' });
  }
  if (turns.length > 0 && turns[turns.length - 1].role === 'user') {
    turns.pop();
  }
  return turns;
}

export function buildTravelCheckIn(
  state: TravelMemoryState,
  persona: TravelPersona
): { text: string; suggestions: string[] } {
  const trip = getActiveTrip(state);
  const name = state.profile.nickname || '여행자님';

  if (!trip) {
    return {
      text: `${persona.emoji} ${name}, 다음 여행 어디로 떠나볼까요? 여행지랑 예산만 말씀해주시면 특가 시세부터 일자별 코스까지 바로 잡아드릴게요!`,
      suggestions: ['도쿄 3박4일 예산 알려줘', '혼자 힐링 여행지 추천해줘', '항공권 특가 잡는 팁'],
    };
  }

  const dday = getDDayLabel(trip.startDate, trip.endDate);
  const budget = computeBudgetSummary(trip.expenses, trip.totalBudgetKRW);
  const unpacked = trip.packingList.filter((p) => !p.packed).length;

  const lines = [`${persona.emoji} ${name}, "${trip.title}" (${dday}) 같이 챙겨볼까요?`];

  if (trip.stage === 'prep') {
    const unbooked = trip.prepItems.filter((p) => p.status !== 'booked').length;
    lines.push(
      unbooked > 0
        ? `아직 예약 미확정 항목이 ${unbooked}건 있어요. 항공·숙소 특가 타이밍이나 지역별 가성비부터 짚어드릴까요?`
        : '준비 예약이 깔끔하네요! 이제 내 스타일에 맞춰 일자별 계획을 다듬어볼까요?'
    );
  } else if (trip.stage === 'plan') {
    lines.push('일자별 코스를 내 페이스에 맞게 다듬어드릴 수 있어요. 동선이나 맛집 추가할 곳 있으신가요?');
  } else if (trip.stage === 'live') {
    lines.push(
      `현재 지출 ${formatKRW(budget.totalSpentKRW)} / 잔여 예산 ${formatKRW(budget.remainingKRW)} · 미체크 준비물 ${unpacked}개예요. 영수증 사진이나 쓴 금액을 말해두시면 바로 적어둘게요!`
    );
  } else {
    lines.push('여행 수고 많으셨어요! 정산 마무리나 사진 정리·회고록 작성이 필요하면 바로 불러주세요.');
  }

  return {
    text: lines.join('\n'),
    suggestions: [
      `${trip.destination} 항공·숙소 특가 팁 알려줘`,
      `방금 라멘 1500${trip.currency} 썼어 기록해줘`,
      '준비물에 보조배터리 추가해줘',
    ],
  };
}

export function hasMessageOnDate(messages: ChatMessage[], dateKey: string): boolean {
  return messages.some((m) => formatDateKey(new Date(m.createdAt)) === dateKey);
}

export function visibleStreamText(textSoFar: string): string {
  const idx = textSoFar.indexOf(TRAVEL_META_MARKER);
  if (idx !== -1) return textSoFar.slice(0, idx).trimEnd();
  for (let len = Math.min(TRAVEL_META_MARKER.length - 1, textSoFar.length); len > 0; len--) {
    if (textSoFar.endsWith(TRAVEL_META_MARKER.slice(0, len))) {
      return textSoFar.slice(0, -len).trimEnd();
    }
  }
  return textSoFar;
}

export const EMOJI_RE: RegExp = (() => {
  try {
    return new RegExp('\\p{Extended_Pictographic}|\\uFE0F|\\u200D', 'gu');
  } catch {
    return /[\u2600-\u27BF\uFE0F\u200D]|[\uD83C-\uDBFF][\uDC00-\uDFFF]/g;
  }
})();

export function cleanTextForSpeech(text: string): string {
  return text
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_#`>~]/g, '')
    .replace(EMOJI_RE, '')
    .replace(/[•·]/g, ', ')
    .replace(/\s+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}
