import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  AIProviderConfig,
  ChatMessage,
  DealAlertConfig,
  DealBriefing,
  ExpenseEntry,
  ItineraryDay,
  ItineraryItem,
  PackingItem,
  PostTripTask,
  PrepItem,
  TravelMemoryState,
  TravelPersona,
  TravelStyleProfile,
  Trip,
  TripPhoto,
  TripStage,
  WrapUpReport,
} from '../types';
import { BUILT_IN_PERSONAS, getPersonaById } from '../personas/builtInPersonas';
import {
  fetchLiveExchangeRates,
  isRateCacheStale,
} from '../services/exchange/exchangeRateService';
import {
  DEFAULT_DEAL_ALERT,
  syncTripDealAlerts,
} from '../services/notifications/dealAlertService';
import {
  createInitialState,
  exportBackupJson,
  loadAppState,
  parseBackupJson,
  saveAppState,
} from '../services/storage/appStorage';
import {
  createDefaultAIConfig,
  loadAIConfig,
  saveAIConfig,
} from '../services/storage/secureStorage';
import { createId, getTripDates } from '../utils/date';
import { createNewTrip } from '../utils/tripDefaults';

interface AppContextValue {
  state: TravelMemoryState;
  aiConfig: AIProviderConfig;
  isHydrated: boolean;
  activePersona: TravelPersona;
  allPersonas: TravelPersona[];
  activeTrip: Trip;

  // Profile & AI & Personas
  updateProfile: (patch: Partial<TravelStyleProfile>) => void;
  updateAIConfig: (patch: Partial<AIProviderConfig>) => Promise<void>;
  selectPersona: (personaId: string) => void;
  upsertCustomPersona: (persona: TravelPersona) => void;
  deleteCustomPersona: (personaId: string) => void;

  // Trip management
  selectTrip: (tripId: string) => void;
  createTrip: (params: Parameters<typeof createNewTrip>[0]) => Trip;
  updateTrip: (tripId: string, patch: Partial<Trip>) => void;
  deleteTrip: (tripId: string) => void;
  setTripStage: (stage: TripStage) => void;

  // Stage 1: Prep
  addPrepItem: (item: Omit<PrepItem, 'id'>, tripId?: string) => string;
  updatePrepItem: (id: string, patch: Partial<PrepItem>) => void;
  deletePrepItem: (id: string) => void;
  setDealBriefing: (briefing: DealBriefing) => void;
  updateDealAlert: (patch: Partial<DealAlertConfig>) => Promise<{ ok: boolean; message: string }>;

  // Live Exchange Rates
  isRefreshingRates: boolean;
  refreshExchangeRates: (force?: boolean) => Promise<{ ok: boolean; message: string }>;

  // Stage 2: Plan (Itinerary)
  replaceItinerary: (days: ItineraryDay[]) => void;
  addItineraryItem: (dayNumber: number, item: Omit<ItineraryItem, 'id'>, tripId?: string) => string;
  updateItineraryItem: (dayNumber: number, itemId: string, patch: Partial<ItineraryItem>) => void;
  moveItineraryItemToDay: (fromDay: number, toDay: number, itemId: string) => void;
  deleteItineraryItem: (dayNumber: number, itemId: string) => void;
  updateDayTheme: (dayNumber: number, theme: string) => void;
  replaceDayPlan: (dayNumber: number, theme: string, items: ItineraryItem[]) => void;

  // Stage 3: Live (Expenses + Packing)
  addExpense: (entry: Omit<ExpenseEntry, 'id' | 'createdAt'>, tripId?: string) => string;
  deleteExpense: (id: string) => void;
  addPackingItem: (item: Omit<PackingItem, 'id'>, tripId?: string) => string;
  addPackingItemsBatch: (items: PackingItem[]) => void;
  togglePackingItem: (id: string) => void;
  deletePackingItem: (id: string) => void;

  // Stage 4: Done (Post-trip tasks + Photos + WrapUp)
  addPostTripTask: (task: Omit<PostTripTask, 'id'>) => string;
  togglePostTripTask: (id: string) => void;
  deletePostTripTask: (id: string) => void;
  addTripPhoto: (photo: Omit<TripPhoto, 'id' | 'createdAt'>) => string;
  updateTripPhoto: (id: string, patch: Partial<TripPhoto>) => void;
  deleteTripPhoto: (id: string) => void;
  toggleSettledTransfer: (transferKey: string) => void;
  setWrapUpReport: (report: WrapUpReport) => void;

  // Chat & Memories
  addChatMessage: (message: ChatMessage) => void;
  updateChatMessage: (id: string, patch: Partial<ChatMessage>) => void;
  clearChat: () => void;
  addTravelMemory: (fact: string) => string;
  deleteTravelMemory: (id: string) => void;

  // Backup / Reset
  exportBackup: () => string;
  importBackup: (jsonText: string) => void;
  resetAllData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<TravelMemoryState>(() => createInitialState());
  const [aiConfig, setAIConfig] = useState<AIProviderConfig>(() => createDefaultAIConfig());
  const [isHydrated, setIsHydrated] = useState(false);
  const [isRefreshingRates, setIsRefreshingRates] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [loadedState, loadedAI] = await Promise.all([loadAppState(), loadAIConfig()]);
      if (!mounted) return;
      setState(loadedState);
      setAIConfig(loadedAI);
      setIsHydrated(true);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    saveAppState(state).catch(() => {});
  }, [state, isHydrated]);

  const allPersonas = useMemo(
    () => [...BUILT_IN_PERSONAS, ...state.customPersonas],
    [state.customPersonas]
  );

  const activePersona = useMemo(
    () => getPersonaById(state.selectedPersonaId, state.customPersonas),
    [state.selectedPersonaId, state.customPersonas]
  );

  const activeTrip = useMemo(
    () => state.trips.find((t) => t.id === state.activeTripId) ?? state.trips[0],
    [state.trips, state.activeTripId]
  );

  const mutateTrip = useCallback(
    (updater: (trip: Trip) => Trip, targetTripId?: string) => {
      setState((prev) => {
        const id = targetTripId ?? prev.activeTripId ?? prev.trips[0]?.id;
        return {
          ...prev,
          trips: prev.trips.map((t) =>
            t.id === id ? { ...updater(t), updatedAt: new Date().toISOString() } : t
          ),
        };
      });
    },
    []
  );

  const updateProfile = useCallback((patch: Partial<TravelStyleProfile>) => {
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...patch },
    }));
  }, []);

  const updateAIConfig = useCallback(async (patch: Partial<AIProviderConfig>) => {
    setAIConfig((prev) => {
      const next = { ...prev, ...patch };
      saveAIConfig(next).catch(() => {});
      return next;
    });
  }, []);

  const selectPersona = useCallback((personaId: string) => {
    setState((prev) => ({ ...prev, selectedPersonaId: personaId }));
  }, []);

  const upsertCustomPersona = useCallback((persona: TravelPersona) => {
    setState((prev) => {
      const exists = prev.customPersonas.some((p) => p.id === persona.id);
      const customPersonas = exists
        ? prev.customPersonas.map((p) => (p.id === persona.id ? persona : p))
        : [...prev.customPersonas, persona];
      return { ...prev, customPersonas, selectedPersonaId: persona.id };
    });
  }, []);

  const deleteCustomPersona = useCallback((personaId: string) => {
    setState((prev) => ({
      ...prev,
      customPersonas: prev.customPersonas.filter((p) => p.id !== personaId),
      selectedPersonaId:
        prev.selectedPersonaId === personaId ? BUILT_IN_PERSONAS[0].id : prev.selectedPersonaId,
    }));
  }, []);

  const selectTrip = useCallback((tripId: string) => {
    setState((prev) => ({ ...prev, activeTripId: tripId }));
  }, []);

  const createTrip = useCallback((params: Parameters<typeof createNewTrip>[0]) => {
    const trip = createNewTrip(params);
    setState((prev) => ({
      ...prev,
      trips: [trip, ...prev.trips],
      activeTripId: trip.id,
    }));
    return trip;
  }, []);

  const updateTrip = useCallback((tripId: string, patch: Partial<Trip>) => {
    mutateTrip((t) => {
      const next = { ...t, ...patch };
      if (patch.startDate || patch.endDate) {
        const dates = getTripDates(next.startDate, next.endDate);
        next.itinerary = dates.map((date, idx) => {
          const existing = t.itinerary[idx];
          return existing
            ? { ...existing, dayNumber: idx + 1, date }
            : { dayNumber: idx + 1, date, theme: `Day ${idx + 1} 일정`, items: [] };
        });
      }
      return next;
    }, tripId);
  }, [mutateTrip]);

  const deleteTrip = useCallback((tripId: string) => {
    setState((prev) => {
      const remaining = prev.trips.filter((t) => t.id !== tripId);
      if (remaining.length === 0) {
        const fallback = createInitialState().trips[0];
        return { ...prev, trips: [fallback], activeTripId: fallback.id };
      }
      return {
        ...prev,
        trips: remaining,
        activeTripId: prev.activeTripId === tripId ? remaining[0].id : prev.activeTripId,
      };
    });
  }, []);

  const setTripStage = useCallback(
    (stage: TripStage) => {
      mutateTrip((t) => ({ ...t, stage }));
    },
    [mutateTrip]
  );

  // Stage 1: Prep
  const addPrepItem = useCallback(
    (item: Omit<PrepItem, 'id'>, tripId?: string) => {
      const id = createId('prep');
      mutateTrip(
        (t) => ({
          ...t,
          prepItems: [{ ...item, id }, ...t.prepItems],
        }),
        tripId
      );
      return id;
    },
    [mutateTrip]
  );

  const updatePrepItem = useCallback(
    (id: string, patch: Partial<PrepItem>) => {
      mutateTrip((t) => ({
        ...t,
        prepItems: t.prepItems.map((p) => (p.id === id ? { ...p, ...patch } : p)),
      }));
    },
    [mutateTrip]
  );

  const deletePrepItem = useCallback(
    (id: string) => {
      mutateTrip((t) => ({
        ...t,
        prepItems: t.prepItems.filter((p) => p.id !== id),
      }));
    },
    [mutateTrip]
  );

  const setDealBriefing = useCallback(
    (dealBriefing: DealBriefing) => {
      mutateTrip((t) => ({ ...t, dealBriefing }));
    },
    [mutateTrip]
  );

  const updateDealAlert = useCallback(
    async (patch: Partial<DealAlertConfig>): Promise<{ ok: boolean; message: string }> => {
      const nextCfg: DealAlertConfig = {
        ...DEFAULT_DEAL_ALERT,
        ...(activeTrip.dealAlert ?? {}),
        ...patch,
      };
      const updatedTrip: Trip = { ...activeTrip, dealAlert: nextCfg };
      mutateTrip((t) => ({ ...t, dealAlert: nextCfg }));
      const res = await syncTripDealAlerts(updatedTrip, activePersona);
      return { ok: res.ok, message: res.message };
    },
    [activeTrip, activePersona, mutateTrip]
  );

  const refreshExchangeRates = useCallback(
    async (force = false): Promise<{ ok: boolean; message: string }> => {
      if (!force && !isRateCacheStale(state.exchangeRateCache)) {
        return { ok: true, message: '최신 환율이 이미 적용되어 있어요.' };
      }
      setIsRefreshingRates(true);
      try {
        const cache = await fetchLiveExchangeRates();
        setState((prev) => ({
          ...prev,
          exchangeRateCache: cache,
          trips: prev.trips.map((t) => {
            if (t.autoSyncExchangeRate === false) return t;
            const liveRate = cache.ratesToKRW[t.currency.toUpperCase()];
            if (!liveRate || t.currency.toUpperCase() === 'KRW') return t;
            return {
              ...t,
              exchangeRateToKRW: liveRate,
              exchangeRateUpdatedAt: cache.updatedAt,
            };
          }),
        }));
        const curRate = cache.ratesToKRW[activeTrip.currency.toUpperCase()];
        return {
          ok: true,
          message:
            curRate && activeTrip.currency !== 'KRW'
              ? `실시간 환율 반영됨 (1 ${activeTrip.currency} = ${curRate}원)`
              : `실시간 환율 갱신 완료 (${cache.source})`,
        };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : '환율 갱신에 실패했어요. 기본 환율을 사용합니다.',
        };
      } finally {
        setIsRefreshingRates(false);
      }
    },
    [state.exchangeRateCache, activeTrip.currency]
  );

  // Silent background exchange-rate refresh on launch if cache is stale (>6h)
  useEffect(() => {
    if (!isHydrated) return;
    if (isRateCacheStale(state.exchangeRateCache)) {
      refreshExchangeRates(false).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHydrated]);

  // Stage 2: Itinerary
  const replaceItinerary = useCallback(
    (itinerary: ItineraryDay[]) => {
      mutateTrip((t) => ({ ...t, itinerary }));
    },
    [mutateTrip]
  );

  const addItineraryItem = useCallback(
    (dayNumber: number, item: Omit<ItineraryItem, 'id'>, tripId?: string) => {
      const id = createId('it');
      mutateTrip((t) => {
        const exists = t.itinerary.some((d) => d.dayNumber === dayNumber);
        const targetDay = exists ? dayNumber : t.itinerary[0]?.dayNumber ?? 1;
        const itinerary = t.itinerary.map((d) => {
          if (d.dayNumber !== targetDay) return d;
          const nextItems = [...d.items, { ...item, id }].sort((a, b) =>
            a.time.localeCompare(b.time)
          );
          return { ...d, items: nextItems };
        });
        return { ...t, itinerary };
      }, tripId);
      return id;
    },
    [mutateTrip]
  );

  const updateItineraryItem = useCallback(
    (dayNumber: number, itemId: string, patch: Partial<ItineraryItem>) => {
      mutateTrip((t) => ({
        ...t,
        itinerary: t.itinerary.map((d) =>
          d.dayNumber === dayNumber
            ? {
                ...d,
                items: d.items
                  .map((it) => (it.id === itemId ? { ...it, ...patch } : it))
                  .sort((a, b) => a.time.localeCompare(b.time)),
              }
            : d
        ),
      }));
    },
    [mutateTrip]
  );

  const deleteItineraryItem = useCallback(
    (dayNumber: number, itemId: string) => {
      mutateTrip((t) => ({
        ...t,
        itinerary: t.itinerary.map((d) =>
          d.dayNumber === dayNumber
            ? { ...d, items: d.items.filter((it) => it.id !== itemId) }
            : d
        ),
      }));
    },
    [mutateTrip]
  );

  const updateDayTheme = useCallback(
    (dayNumber: number, theme: string) => {
      mutateTrip((t) => ({
        ...t,
        itinerary: t.itinerary.map((d) => (d.dayNumber === dayNumber ? { ...d, theme } : d)),
      }));
    },
    [mutateTrip]
  );

  const moveItineraryItemToDay = useCallback(
    (fromDay: number, toDay: number, itemId: string) => {
      if (fromDay === toDay) return;
      mutateTrip((t) => {
        const source = t.itinerary.find((d) => d.dayNumber === fromDay);
        const moving = source?.items.find((it) => it.id === itemId);
        if (!moving) return t;
        return {
          ...t,
          itinerary: t.itinerary.map((d) => {
            if (d.dayNumber === fromDay) {
              return { ...d, items: d.items.filter((it) => it.id !== itemId) };
            }
            if (d.dayNumber === toDay) {
              return {
                ...d,
                items: [...d.items, moving].sort((a, b) => a.time.localeCompare(b.time)),
              };
            }
            return d;
          }),
        };
      });
    },
    [mutateTrip]
  );

  const replaceDayPlan = useCallback(
    (dayNumber: number, theme: string, items: ItineraryItem[]) => {
      mutateTrip((t) => ({
        ...t,
        itinerary: t.itinerary.map((d) =>
          d.dayNumber === dayNumber
            ? { ...d, theme, items: [...items].sort((a, b) => a.time.localeCompare(b.time)) }
            : d
        ),
      }));
    },
    [mutateTrip]
  );

  // Stage 3: Expenses & Packing
  const addExpense = useCallback(
    (entry: Omit<ExpenseEntry, 'id' | 'createdAt'>, tripId?: string) => {
      const id = createId('exp');
      mutateTrip(
        (t) => ({
          ...t,
          expenses: [{ ...entry, id, createdAt: new Date().toISOString() }, ...t.expenses],
        }),
        tripId
      );
      return id;
    },
    [mutateTrip]
  );

  const deleteExpense = useCallback(
    (id: string) => {
      mutateTrip((t) => ({
        ...t,
        expenses: t.expenses.filter((e) => e.id !== id),
      }));
    },
    [mutateTrip]
  );

  const addPackingItem = useCallback(
    (item: Omit<PackingItem, 'id'>, tripId?: string) => {
      const id = createId('pack');
      mutateTrip(
        (t) => ({
          ...t,
          packingList: [{ ...item, id }, ...t.packingList],
        }),
        tripId
      );
      return id;
    },
    [mutateTrip]
  );

  const addPackingItemsBatch = useCallback(
    (items: PackingItem[]) => {
      mutateTrip((t) => {
        const existingNames = new Set(t.packingList.map((p) => p.name.trim().toLowerCase()));
        const uniqueNew = items.filter((i) => !existingNames.has(i.name.trim().toLowerCase()));
        return {
          ...t,
          packingList: [...uniqueNew, ...t.packingList],
        };
      });
    },
    [mutateTrip]
  );

  const togglePackingItem = useCallback(
    (id: string) => {
      mutateTrip((t) => ({
        ...t,
        packingList: t.packingList.map((p) => (p.id === id ? { ...p, packed: !p.packed } : p)),
      }));
    },
    [mutateTrip]
  );

  const deletePackingItem = useCallback(
    (id: string) => {
      mutateTrip((t) => ({
        ...t,
        packingList: t.packingList.filter((p) => p.id !== id),
      }));
    },
    [mutateTrip]
  );

  // Stage 4: Post-trip tasks, photos & wrap-up
  const addPostTripTask = useCallback(
    (task: Omit<PostTripTask, 'id'>) => {
      const id = createId('post');
      mutateTrip((t) => ({
        ...t,
        postTripTasks: [{ ...task, id }, ...t.postTripTasks],
      }));
      return id;
    },
    [mutateTrip]
  );

  const togglePostTripTask = useCallback(
    (id: string) => {
      mutateTrip((t) => ({
        ...t,
        postTripTasks: t.postTripTasks.map((task) =>
          task.id === id ? { ...task, done: !task.done } : task
        ),
      }));
    },
    [mutateTrip]
  );

  const deletePostTripTask = useCallback(
    (id: string) => {
      mutateTrip((t) => ({
        ...t,
        postTripTasks: t.postTripTasks.filter((task) => task.id !== id),
      }));
    },
    [mutateTrip]
  );

  const addTripPhoto = useCallback(
    (photo: Omit<TripPhoto, 'id' | 'createdAt'>) => {
      const id = createId('photo');
      mutateTrip((t) => ({
        ...t,
        photos: [{ ...photo, id, createdAt: new Date().toISOString() }, ...t.photos],
      }));
      return id;
    },
    [mutateTrip]
  );

  const updateTripPhoto = useCallback(
    (id: string, patch: Partial<TripPhoto>) => {
      mutateTrip((t) => ({
        ...t,
        photos: t.photos.map((p) => (p.id === id ? { ...p, ...patch } : p)),
      }));
    },
    [mutateTrip]
  );

  const deleteTripPhoto = useCallback(
    (id: string) => {
      mutateTrip((t) => ({
        ...t,
        photos: t.photos.filter((p) => p.id !== id),
      }));
    },
    [mutateTrip]
  );

  const toggleSettledTransfer = useCallback(
    (transferKey: string) => {
      mutateTrip((t) => {
        const cur = t.settledTransferKeys ?? [];
        const has = cur.includes(transferKey);
        return {
          ...t,
          settledTransferKeys: has ? cur.filter((k) => k !== transferKey) : [...cur, transferKey],
        };
      });
    },
    [mutateTrip]
  );

  const setWrapUpReport = useCallback(
    (wrapUpReport: WrapUpReport) => {
      mutateTrip((t) => ({ ...t, wrapUpReport }));
    },
    [mutateTrip]
  );

  // Chat & Memories
  const addChatMessage = useCallback((message: ChatMessage) => {
    setState((prev) => ({
      ...prev,
      chatMessages: [...prev.chatMessages, message].slice(-120),
    }));
  }, []);

  const updateChatMessage = useCallback((id: string, patch: Partial<ChatMessage>) => {
    setState((prev) => ({
      ...prev,
      chatMessages: prev.chatMessages.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }));
  }, []);

  const clearChat = useCallback(() => {
    setState((prev) => ({ ...prev, chatMessages: [] }));
  }, []);

  const addTravelMemory = useCallback((fact: string) => {
    const clean = fact.trim();
    const id = createId('mem');
    if (!clean) return id;
    setState((prev) => {
      if (prev.travelMemories.some((m) => m.fact === clean)) return prev;
      return {
        ...prev,
        travelMemories: [
          { id, fact: clean, createdAt: new Date().toISOString() },
          ...prev.travelMemories,
        ].slice(0, 40),
      };
    });
    return id;
  }, []);

  const deleteTravelMemory = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      travelMemories: prev.travelMemories.filter((m) => m.id !== id),
    }));
  }, []);

  const exportBackup = useCallback(() => exportBackupJson(state), [state]);

  const importBackup = useCallback((jsonText: string) => {
    const parsed = parseBackupJson(jsonText);
    setState(parsed);
  }, []);

  const resetAllData = useCallback(() => {
    setState(createInitialState());
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      state,
      aiConfig,
      isHydrated,
      activePersona,
      allPersonas,
      activeTrip,
      updateProfile,
      updateAIConfig,
      selectPersona,
      upsertCustomPersona,
      deleteCustomPersona,
      selectTrip,
      createTrip,
      updateTrip,
      deleteTrip,
      setTripStage,
      addPrepItem,
      updatePrepItem,
      deletePrepItem,
      setDealBriefing,
      updateDealAlert,
      isRefreshingRates,
      refreshExchangeRates,
      replaceItinerary,
      addItineraryItem,
      updateItineraryItem,
      moveItineraryItemToDay,
      deleteItineraryItem,
      updateDayTheme,
      replaceDayPlan,
      addExpense,
      deleteExpense,
      addPackingItem,
      addPackingItemsBatch,
      togglePackingItem,
      deletePackingItem,
      addPostTripTask,
      togglePostTripTask,
      deletePostTripTask,
      addTripPhoto,
      updateTripPhoto,
      deleteTripPhoto,
      toggleSettledTransfer,
      setWrapUpReport,
      addChatMessage,
      updateChatMessage,
      clearChat,
      addTravelMemory,
      deleteTravelMemory,
      exportBackup,
      importBackup,
      resetAllData,
    }),
    [
      state,
      aiConfig,
      isHydrated,
      activePersona,
      allPersonas,
      activeTrip,
      updateProfile,
      updateAIConfig,
      selectPersona,
      upsertCustomPersona,
      deleteCustomPersona,
      selectTrip,
      createTrip,
      updateTrip,
      deleteTrip,
      setTripStage,
      addPrepItem,
      updatePrepItem,
      deletePrepItem,
      setDealBriefing,
      updateDealAlert,
      isRefreshingRates,
      refreshExchangeRates,
      replaceItinerary,
      addItineraryItem,
      updateItineraryItem,
      moveItineraryItemToDay,
      deleteItineraryItem,
      updateDayTheme,
      replaceDayPlan,
      addExpense,
      deleteExpense,
      addPackingItem,
      addPackingItemsBatch,
      togglePackingItem,
      deletePackingItem,
      addPostTripTask,
      togglePostTripTask,
      deletePostTripTask,
      addTripPhoto,
      updateTripPhoto,
      deleteTripPhoto,
      toggleSettledTransfer,
      setWrapUpReport,
      addChatMessage,
      updateChatMessage,
      clearChat,
      addTravelMemory,
      deleteTravelMemory,
      exportBackup,
      importBackup,
      resetAllData,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
