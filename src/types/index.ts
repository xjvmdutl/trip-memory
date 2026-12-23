export type AIProviderId = 'gemini' | 'openai' | 'anthropic' | 'custom';

export interface AIProviderConfig {
  provider: AIProviderId;
  apiKey: string;
  model: string;
  /** Used when provider === 'custom' (BYOA / OpenAI-compatible agent endpoint) */
  customBaseUrl: string;
  /** Optional custom JSON headers for custom agent endpoints */
  customHeadersJson: string;
  /** Allow offline demo preview when no API key is set */
  demoMode: boolean;
}

export type TravelPace = 'relaxed' | 'balanced' | 'packed';
export type BudgetTier = 'budget' | 'moderate' | 'luxury';
export type TravelInterest =
  | 'food'
  | 'cafe'
  | 'nature'
  | 'culture'
  | 'shopping'
  | 'photo'
  | 'nightlife'
  | 'activity';

export interface TravelStyleProfile {
  nickname: string;
  homeCurrency: string;
  pace: TravelPace;
  budgetTier: BudgetTier;
  interests: TravelInterest[];
  accommodationPref: string;
  dietaryAndNotes: string;
}

export interface TravelPersona {
  id: string;
  name: string;
  title: string;
  emoji: string;
  accentColor: string;
  tagline: string;
  toneDescription: string;
  catchphrase: string;
  systemPrompt: string;
  isCustom?: boolean;
}

export type TripStage = 'prep' | 'plan' | 'live' | 'done';

export type PrepCategory = 'flight' | 'stay' | 'pass' | 'sim' | 'insurance' | 'etc';
export type PrepStatus = 'searching' | 'watching' | 'booked';

export interface PrepItem {
  id: string;
  category: PrepCategory;
  title: string;
  provider?: string;
  estimatedKRW: number;
  dealPriceKRW?: number;
  actualKRW?: number;
  isHotDeal?: boolean;
  dealNote?: string;
  bookingUrl?: string;
  status: PrepStatus;
  memo?: string;
}

export interface DealAlertConfig {
  enabled: boolean;
  cadence: 'daily' | 'weekly';
  /** JS day numbers: 0=Sun, 1=Mon, ..., 6=Sat */
  weekdays: number[];
  hour: number;
  minute: number;
  targetFlightKRW?: number;
}

export interface ExchangeRateCache {
  /** Map of currency code (e.g. 'JPY') -> KRW per 1 unit of that currency */
  ratesToKRW: Record<string, number>;
  updatedAt: string;
  source: string;
}

export type DestinationVibe = 'relax' | 'food_city' | 'nature' | 'budget_deal';

export interface DestinationRecommendation {
  id: string;
  destination: string;
  country: string;
  currency: string;
  recommendedNights: number;
  estimatedTotalKRW: number;
  flightEstimateKRW: number;
  stayEstimateKRW: number;
  dealHighlight: string;
  reason: string;
  bestFor: string;
}

export interface AreaRecommendation {
  name: string;
  vibe: string;
  avgNightKRW: string;
  pros: string;
  cons?: string;
}

export interface DealBriefing {
  summary: string;
  flightRange: string;
  stayRange: string;
  dailyFoodBudget: string;
  recommendedAreas?: AreaRecommendation[];
  bestTimingTips: string[];
  moneySavingTips: string[];
  updatedAt: string;
  isDemo?: boolean;
}

export type ItineraryCategory =
  | 'spot'
  | 'food'
  | 'cafe'
  | 'transit'
  | 'stay'
  | 'shopping'
  | 'flight';

export interface ItineraryItem {
  id: string;
  time: string; // e.g. '10:30'
  title: string;
  location?: string;
  category: ItineraryCategory;
  estimatedKRW?: number;
  bookingNeeded?: boolean;
  booked?: boolean;
  notes?: string;
  completed?: boolean;
}

export interface ItineraryDay {
  dayNumber: number;
  date: string; // YYYY-MM-DD
  theme: string;
  items: ItineraryItem[];
}

export type ExpenseCategory =
  | 'food'
  | 'transit'
  | 'stay'
  | 'shopping'
  | 'activity'
  | 'flight'
  | 'etc';

export type PaymentMethod = 'card' | 'cash' | 'ic';

export interface ExpenseEntry {
  id: string;
  date: string; // YYYY-MM-DD
  dayNumber?: number;
  time?: string;
  title: string;
  category: ExpenseCategory;
  amountOriginal: number;
  currency: string;
  amountKRW: number;
  paidBy: string;
  splitAmong: string[];
  paymentMethod: PaymentMethod;
  receiptImageUri?: string;
  memo?: string;
  createdAt: string;
}

export type PackingCategory =
  | 'docs'
  | 'clothes'
  | 'electronics'
  | 'toiletries'
  | 'medicine'
  | 'etc';

export interface PackingItem {
  id: string;
  category: PackingCategory;
  name: string;
  quantity: number;
  essential?: boolean;
  packed: boolean;
}

export type PostTripCategory =
  | 'settlement'
  | 'photo'
  | 'laundry'
  | 'admin'
  | 'review';

export interface PostTripTask {
  id: string;
  category: PostTripCategory;
  title: string;
  done: boolean;
  memo?: string;
}

export type PhotoCategory = 'scenery' | 'food' | 'people' | 'receipt' | 'etc';

export interface TripPhoto {
  id: string;
  uri: string;
  dayNumber?: number;
  caption: string;
  location?: string;
  category: PhotoCategory;
  isBestShot: boolean;
  createdAt: string;
}

export interface WrapUpReport {
  headline: string;
  summary: string;
  highlights: string[];
  spendingInsight: string;
  nextTripTip: string;
  createdAt: string;
  personaId: string;
  isDemo?: boolean;
}

export interface Trip {
  id: string;
  title: string;
  destination: string;
  country: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  stage: TripStage;
  companions: string[];
  currency: string;
  exchangeRateToKRW: number;
  exchangeRateUpdatedAt?: string;
  autoSyncExchangeRate?: boolean;
  totalBudgetKRW: number;
  styleNote?: string;
  prepItems: PrepItem[];
  dealBriefing?: DealBriefing;
  dealAlert?: DealAlertConfig;
  itinerary: ItineraryDay[];
  expenses: ExpenseEntry[];
  packingList: PackingItem[];
  postTripTasks: PostTripTask[];
  photos: TripPhoto[];
  /** Transfer keys (`from->to`) marked as paid/settled by user */
  settledTransferKeys?: string[];
  wrapUpReport?: WrapUpReport;
  createdAt: string;
  updatedAt: string;
}

export interface ChatAppliedAction {
  kind: 'expense' | 'packing' | 'itinerary' | 'prep' | 'memory';
  label: string;
  refId?: string;
  tripId?: string;
  dayNumber?: number;
  undone?: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  personaId: string;
  createdAt: string;
  isDemo?: boolean;
  isError?: boolean;
  isCheckIn?: boolean;
  hasImage?: boolean;
  actions?: ChatAppliedAction[];
  suggestions?: string[];
}

export interface TravelMemoryFact {
  id: string;
  fact: string;
  createdAt: string;
}

export interface TravelMemoryState {
  profile: TravelStyleProfile;
  selectedPersonaId: string;
  customPersonas: TravelPersona[];
  trips: Trip[];
  activeTripId: string;
  chatMessages: ChatMessage[];
  travelMemories: TravelMemoryFact[];
  exchangeRateCache?: ExchangeRateCache;
}
