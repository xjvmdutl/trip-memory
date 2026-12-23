import { ExpenseCategory, ExpenseEntry } from '../types';

export interface CurrencyPreset {
  code: string;
  symbol: string;
  name: string;
  defaultRateToKRW: number;
  stepHint: string;
}

export const CURRENCY_PRESETS: CurrencyPreset[] = [
  { code: 'KRW', symbol: '₩', name: '한국 원', defaultRateToKRW: 1, stepHint: '1원' },
  { code: 'JPY', symbol: '¥', name: '일본 엔', defaultRateToKRW: 9.3, stepHint: '100엔 ≈ 930원' },
  { code: 'USD', symbol: '$', name: '미국 달러', defaultRateToKRW: 1380, stepHint: '1달러 ≈ 1,380원' },
  { code: 'EUR', symbol: '€', name: '유로', defaultRateToKRW: 1500, stepHint: '1유로 ≈ 1,500원' },
  { code: 'TWD', symbol: 'NT$', name: '대만 달러', defaultRateToKRW: 43, stepHint: '100대만달러 ≈ 4,300원' },
  { code: 'THB', symbol: '฿', name: '태국 바트', defaultRateToKRW: 40, stepHint: '100바트 ≈ 4,000원' },
  { code: 'VND', symbol: '₫', name: '베트남 동', defaultRateToKRW: 0.055, stepHint: '10만동 ≈ 5,500원' },
  { code: 'SGD', symbol: 'S$', name: '싱가포르 달러', defaultRateToKRW: 1030, stepHint: '1SGD ≈ 1,030원' },
  { code: 'GBP', symbol: '£', name: '영국 파운드', defaultRateToKRW: 1760, stepHint: '1파운드 ≈ 1,760원' },
];

export function getCurrencyPreset(code: string): CurrencyPreset {
  const upper = code.trim().toUpperCase();
  return (
    CURRENCY_PRESETS.find((c) => c.code === upper) ?? {
      code: upper || 'KRW',
      symbol: upper ? `${upper} ` : '₩',
      name: upper || '한국 원',
      defaultRateToKRW: 1,
      stepHint: '',
    }
  );
}

export function convertToKRW(amount: number, exchangeRateToKRW: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const rate = Number.isFinite(exchangeRateToKRW) && exchangeRateToKRW > 0 ? exchangeRateToKRW : 1;
  return Math.round(amount * rate);
}

export function formatKRW(amount: number): string {
  const rounded = Math.round(Number.isFinite(amount) ? amount : 0);
  return `${rounded.toLocaleString('ko-KR')}원`;
}

export function formatCurrency(amount: number, currency: string): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const preset = getCurrencyPreset(currency);
  if (preset.code === 'KRW') {
    return formatKRW(safe);
  }
  const hasDecimals = Math.abs(safe % 1) > 0.001;
  const formatted = hasDecimals
    ? safe.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : Math.round(safe).toLocaleString('en-US');
  return `${preset.symbol}${formatted}`;
}

export interface BudgetSummary {
  totalSpentKRW: number;
  remainingKRW: number;
  spentRatio: number; // 0..1+
  overBudget: boolean;
  byCategory: Record<ExpenseCategory, number>;
}

export function computeBudgetSummary(
  expenses: ExpenseEntry[],
  totalBudgetKRW: number
): BudgetSummary {
  const byCategory: Record<ExpenseCategory, number> = {
    food: 0,
    transit: 0,
    stay: 0,
    shopping: 0,
    activity: 0,
    flight: 0,
    etc: 0,
  };

  let totalSpentKRW = 0;
  for (const e of expenses) {
    const krw = Math.max(0, Math.round(e.amountKRW || 0));
    totalSpentKRW += krw;
    byCategory[e.category] = (byCategory[e.category] ?? 0) + krw;
  }

  const budget = Math.max(0, Math.round(totalBudgetKRW || 0));
  const remainingKRW = budget - totalSpentKRW;
  const spentRatio = budget > 0 ? totalSpentKRW / budget : 0;

  return {
    totalSpentKRW,
    remainingKRW,
    spentRatio,
    overBudget: budget > 0 && totalSpentKRW > budget,
    byCategory,
  };
}
