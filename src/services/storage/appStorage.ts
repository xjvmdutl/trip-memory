import AsyncStorage from '@react-native-async-storage/async-storage';
import { TravelMemoryState } from '../../types';
import { createSampleTokyoTrip } from '../../utils/tripDefaults';

const STATE_KEY = 'tripmemory_state_v1';

export function createInitialState(): TravelMemoryState {
  const sampleTrip = createSampleTokyoTrip();
  return {
    profile: {
      nickname: '여행자',
      homeCurrency: 'KRW',
      pace: 'balanced',
      budgetTier: 'moderate',
      interests: ['food', 'cafe', 'photo'],
      accommodationPref: '역 도보 5~7분 이내 깔끔한 호텔',
      dietaryAndNotes: '',
    },
    selectedPersonaId: 'pro_j',
    customPersonas: [],
    trips: [sampleTrip],
    activeTripId: sampleTrip.id,
    chatMessages: [],
    travelMemories: [],
  };
}

export async function loadAppState(): Promise<TravelMemoryState> {
  const defaults = createInitialState();
  try {
    const raw = await AsyncStorage.getItem(STATE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<TravelMemoryState>;
    const trips =
      Array.isArray(parsed.trips) && parsed.trips.length > 0
        ? parsed.trips
        : defaults.trips;
    const activeTripId =
      parsed.activeTripId && trips.some((t) => t.id === parsed.activeTripId)
        ? parsed.activeTripId
        : trips[0].id;

    return {
      ...defaults,
      ...parsed,
      profile: {
        ...defaults.profile,
        ...(parsed.profile ?? {}),
      },
      trips,
      activeTripId,
    };
  } catch {
    return defaults;
  }
}

export async function saveAppState(state: TravelMemoryState): Promise<void> {
  await AsyncStorage.setItem(STATE_KEY, JSON.stringify(state));
}

export function exportBackupJson(state: TravelMemoryState): string {
  return JSON.stringify(
    {
      app: 'TripMemory',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      data: state,
    },
    null,
    2
  );
}

export function parseBackupJson(jsonText: string): TravelMemoryState {
  const parsed = JSON.parse(jsonText) as {
    app?: string;
    data?: Partial<TravelMemoryState>;
  };

  if (!parsed || typeof parsed !== 'object' || !parsed.data) {
    throw new Error('올바른 TripMemory 백업 JSON 형식이 아닙니다.');
  }

  const defaults = createInitialState();
  const trips =
    Array.isArray(parsed.data.trips) && parsed.data.trips.length > 0
      ? parsed.data.trips
      : defaults.trips;
  const activeTripId =
    parsed.data.activeTripId && trips.some((t) => t.id === parsed.data?.activeTripId)
      ? parsed.data.activeTripId
      : trips[0].id;

  return {
    ...defaults,
    ...parsed.data,
    profile: {
      ...defaults.profile,
      ...(parsed.data.profile ?? {}),
    },
    trips,
    activeTripId,
  };
}
