export function formatDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(dateKey: string, delta: number): string {
  const dt = parseDateKey(dateKey);
  dt.setDate(dt.getDate() + delta);
  return formatDateKey(dt);
}

export function getTripDates(startDate: string, endDate: string): string[] {
  const start = parseDateKey(startDate);
  const end = parseDateKey(endDate);
  const diffDays = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  const count = Math.min(30, Math.max(1, diffDays + 1));
  const result: string[] = [];
  for (let i = 0; i < count; i++) {
    result.push(addDays(startDate, i));
  }
  return result;
}

export function getTripNightsAndDays(startDate: string, endDate: string): {
  nights: number;
  days: number;
  label: string;
} {
  const dates = getTripDates(startDate, endDate);
  const days = dates.length;
  const nights = Math.max(0, days - 1);
  return {
    nights,
    days,
    label: nights === 0 ? '당일치기' : `${nights}박 ${days}일`,
  };
}

export function getDDayLabel(
  startDate: string,
  endDate: string,
  todayKey: string = formatDateKey()
): string {
  const today = parseDateKey(todayKey).getTime();
  const start = parseDateKey(startDate).getTime();
  const end = parseDateKey(endDate).getTime();
  const msPerDay = 1000 * 60 * 60 * 24;

  if (today < start) {
    const left = Math.round((start - today) / msPerDay);
    return `D-${left}`;
  }
  if (today <= end) {
    const dayNum = Math.round((today - start) / msPerDay) + 1;
    return `DAY ${dayNum}`;
  }
  const passed = Math.round((today - end) / msPerDay);
  return `완료 +${passed}일`;
}

export function formatShortDate(dateKey: string): string {
  const dt = parseDateKey(dateKey);
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  return `${dt.getMonth() + 1}/${dt.getDate()}(${days[dt.getDay()]})`;
}

export function createId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}
