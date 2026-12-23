import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { DealAlertConfig, TravelPersona, Trip } from '../../types';
import { formatKRW } from '../../utils/currency';

const DEAL_ALERT_TAG_PREFIX = 'tripmemory_deal_';

export const DEFAULT_DEAL_ALERT: DealAlertConfig = {
  enabled: false,
  cadence: 'weekly',
  weekdays: [2, 4], // 화, 목 (항공권 특가 자주 뜨는 요일)
  hour: 9,
  minute: 0,
};

export const WEEKDAY_LABELS: Array<{ day: number; label: string }> = [
  { day: 1, label: '월' },
  { day: 2, label: '화' },
  { day: 3, label: '수' },
  { day: 4, label: '목' },
  { day: 5, label: '금' },
  { day: 6, label: '토' },
  { day: 0, label: '일' },
];

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export function buildDealAlertMessage(trip: Trip, persona: TravelPersona): {
  title: string;
  body: string;
} {
  const watchingItems = trip.prepItems.filter((p) => p.status !== 'booked');
  const flightItem = watchingItems.find((p) => p.category === 'flight');
  const targetKRW =
    trip.dealAlert?.targetFlightKRW || flightItem?.dealPriceKRW || flightItem?.estimatedKRW;

  const title = `${persona.emoji} [${trip.destination}] 항공 · 숙소 특가 체크 시간!`;
  const targetPart = targetKRW ? `목표가 ${formatKRW(targetKRW)} 이하 특가가 떴는지 ` : '';
  const body =
    watchingItems.length > 0
      ? `${persona.name}: 미확정 준비 항목 ${watchingItems.length}건! ${targetPart}구글 항공편·스카이스캐너·아고다에서 지금 확인해보세요.`
      : `${persona.name}: ${trip.title} 출발 전 무료취소 숙소 더 저렴한 특가가 나왔는지 한 번 점검해볼까요?`;

  return { title, body };
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || !('Notification' in window)) return false;
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') return false;
    const perm = await Notification.requestPermission();
    return perm === 'granted';
  }

  const existing = await Notifications.getPermissionsAsync();
  if (existing.status === 'granted') return true;
  const req = await Notifications.requestPermissionsAsync();
  return req.status === 'granted';
}

export async function cancelTripDealAlerts(tripId: string): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const tag = `${DEAL_ALERT_TAG_PREFIX}${tripId}`;
    for (const n of scheduled) {
      const dataTag = (n.content.data as { tag?: string } | undefined)?.tag;
      if (dataTag === tag) {
        await Notifications.cancelScheduledNotificationAsync(n.identifier);
      }
    }
  } catch {
    // ignore platform errors
  }
}

export async function syncTripDealAlerts(
  trip: Trip,
  persona: TravelPersona
): Promise<{ ok: boolean; count: number; message: string }> {
  const cfg = trip.dealAlert ?? DEFAULT_DEAL_ALERT;
  const tag = `${DEAL_ALERT_TAG_PREFIX}${trip.id}`;

  if (Platform.OS === 'web') {
    if (!cfg.enabled) {
      return { ok: true, count: 0, message: '특가 체크 알림을 껐어요.' };
    }
    const granted = await ensureNotificationPermission();
    const scheduleDesc =
      cfg.cadence === 'daily'
        ? `매일 ${String(cfg.hour).padStart(2, '0')}:${String(cfg.minute).padStart(2, '0')}`
        : `매주 ${cfg.weekdays
            .map((d) => WEEKDAY_LABELS.find((w) => w.day === d)?.label ?? '')
            .join('·')} ${String(cfg.hour).padStart(2, '0')}:${String(cfg.minute).padStart(2, '0')}`;
    return {
      ok: true,
      count: cfg.cadence === 'daily' ? 1 : cfg.weekdays.length,
      message: granted
        ? `알림 설정 저장됨 (${scheduleDesc}). 웹에서는 브라우저 알림 테스트가 가능하며, iOS/Android 앱에서는 백그라운드 푸시로 울려요!`
        : `알림 스케줄(${scheduleDesc})이 저장됐어요. 네이티브 앱(Expo Go)에서는 기기 푸시로 자동 발송돼요!`,
    };
  }

  await cancelTripDealAlerts(trip.id);

  if (!cfg.enabled) {
    return { ok: true, count: 0, message: '특가 체크 알림을 해제했어요.' };
  }

  const granted = await ensureNotificationPermission();
  if (!granted) {
    return {
      ok: false,
      count: 0,
      message: '알림 권한이 거부되어 있어요. 기기 설정에서 알림 권한을 허용해주세요.',
    };
  }

  const { title, body } = buildDealAlertMessage(trip, persona);
  let scheduledCount = 0;

  if (cfg.cadence === 'daily') {
    await Notifications.scheduleNotificationAsync({
      content: { title, body, data: { tag, tripId: trip.id } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: cfg.hour,
        minute: cfg.minute,
      },
    });
    scheduledCount = 1;
  } else {
    const days = cfg.weekdays.length > 0 ? cfg.weekdays : [2, 4];
    for (const jsDay of days) {
      // Expo Notifications weekday: 1 = Sunday .. 7 = Saturday
      const expoWeekday = jsDay + 1;
      await Notifications.scheduleNotificationAsync({
        content: { title, body, data: { tag, tripId: trip.id } },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
          weekday: expoWeekday,
          hour: cfg.hour,
          minute: cfg.minute,
        },
      });
      scheduledCount += 1;
    }
  }

  return {
    ok: true,
    count: scheduledCount,
    message: `특가 체크 알림 ${scheduledCount}건이 기기에 예약됐어요! (서버 0원 로컬 푸시)`,
  };
}

export async function sendTestDealAlert(
  trip: Trip,
  persona: TravelPersona
): Promise<{ ok: boolean; message: string }> {
  const { title, body } = buildDealAlertMessage(trip, persona);

  if (Platform.OS === 'web') {
    const granted = await ensureNotificationPermission();
    if (granted && typeof window !== 'undefined' && 'Notification' in window) {
      new Notification(title, { body });
      return { ok: true, message: '브라우저 테스트 알림을 보냈어요!' };
    }
    return { ok: true, message: `미리보기: ${title}\n${body}` };
  }

  const granted = await ensureNotificationPermission();
  if (!granted) {
    return { ok: false, message: '알림 권한을 허용해야 테스트 알림이 울려요.' };
  }

  await Notifications.scheduleNotificationAsync({
    content: { title, body, data: { tripId: trip.id, test: true } },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 2,
      repeats: false,
    },
  });

  return { ok: true, message: '2초 뒤 테스트 특가 알림이 울립니다!' };
}
