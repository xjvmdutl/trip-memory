import { ExchangeRateCache } from '../../types';

/** Rounds KRW-per-unit rate sensibly according to currency scale (e.g. VND 0.0552, JPY 9.32, USD 1385). */
export function roundExchangeRate(rate: number): number {
  if (!Number.isFinite(rate) || rate <= 0) return 1;
  if (rate < 1) return Math.round(rate * 10000) / 10000;
  if (rate < 100) return Math.round(rate * 100) / 100;
  return Math.round(rate * 10) / 10;
}

/**
 * Converts a base-KRW rates table (1 KRW = X foreign currency) into
 * KRW-per-1-foreign-unit rates (1 foreign currency = Y KRW).
 */
export function invertKRWRates(
  krwToForeignRates: Record<string, number>
): Record<string, number> {
  const result: Record<string, number> = { KRW: 1 };
  for (const [code, foreignPerKrw] of Object.entries(krwToForeignRates)) {
    if (typeof foreignPerKrw === 'number' && Number.isFinite(foreignPerKrw) && foreignPerKrw > 0) {
      result[code.toUpperCase()] = roundExchangeRate(1 / foreignPerKrw);
    }
  }
  return result;
}

export function isRateCacheStale(
  cache: ExchangeRateCache | undefined,
  maxAgeMs = 6 * 60 * 60 * 1000
): boolean {
  if (!cache?.updatedAt || !cache.ratesToKRW) return true;
  const ts = Date.parse(cache.updatedAt);
  if (!Number.isFinite(ts)) return true;
  return Date.now() - ts > maxAgeMs;
}

/**
 * Fetches live exchange rates (KRW base) with zero API key required.
 * Tries open.er-api.com first (160+ currencies including JPY/TWD/THB/VND),
 * then falls back to Frankfurter API.
 */
export async function fetchLiveExchangeRates(): Promise<ExchangeRateCache> {
  // 1. Primary: ExchangeRate-API Open Access (free, CORS-friendly, no key)
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/KRW');
    if (res.ok) {
      const data = (await res.json()) as {
        result?: string;
        rates?: Record<string, number>;
      };
      if (data?.rates && Object.keys(data.rates).length > 5) {
        return {
          ratesToKRW: invertKRWRates(data.rates),
          updatedAt: new Date().toISOString(),
          source: 'ExchangeRate-API',
        };
      }
    }
  } catch {
    // Fall through to secondary provider
  }

  // 2. Fallback: Frankfurter (ECB reference rates, free, CORS-friendly, no key)
  const fallbackRes = await fetch('https://api.frankfurter.app/latest?from=KRW');
  if (!fallbackRes.ok) {
    throw new Error(`환율 서버 응답 오류 (${fallbackRes.status})`);
  }
  const fallbackData = (await fallbackRes.json()) as {
    rates?: Record<string, number>;
  };
  if (!fallbackData?.rates) {
    throw new Error('환율 데이터를 파싱하지 못했습니다.');
  }

  return {
    ratesToKRW: invertKRWRates(fallbackData.rates),
    updatedAt: new Date().toISOString(),
    source: 'Frankfurter (ECB)',
  };
}

export function formatRateTimestamp(iso?: string): string {
  if (!iso) return '기본 환율';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '기본 환율';
  const m = dt.getMonth() + 1;
  const d = dt.getDate();
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${m}/${d} ${hh}:${mm} 기준`;
}
