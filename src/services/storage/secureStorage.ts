import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { AIProviderConfig, AIProviderId } from '../../types';

const AI_CONFIG_KEY = 'tripmemory_ai_config_v1';

export const DEFAULT_MODELS: Record<AIProviderId, string> = {
  gemini: 'gemini-3.5-flash-lite',
  openai: 'gpt-6-luna',
  anthropic: 'claude-sonnet-5-5',
  custom: 'default',
};

/**
 * Models their providers have retired (or are about to). Saved configs that still point at
 * them are moved to a current model on load so calls don't fail.
 */
const RETIRED_MODELS: Record<string, string> = {
  // Gemini (Google)
  'gemini-2.5-flash': 'gemini-3.5-flash-lite',
  'gemini-2.5-flash-lite': 'gemini-3.5-flash-lite',
  'gemini-2.5-pro': 'gemini-3.8-flash',
  'gemini-2.0-flash': 'gemini-3.5-flash-lite',
  'gemini-2.0-flash-lite': 'gemini-3.5-flash-lite',
  'gemini-3.5-flash': 'gemini-3.6-flash',
  // OpenAI (shutdown 2027-01-14)
  'gpt-4o-mini': 'gpt-6-luna',
  'gpt-4o': 'gpt-6-luna',
  'gpt-4.1-mini': 'gpt-6-luna',
  // Anthropic (retired)
  'claude-sonnet-4-20250514': 'claude-sonnet-5-5',
  'claude-3-7-sonnet-latest': 'claude-sonnet-5-5',
  'claude-3-7-sonnet-20250219': 'claude-sonnet-5-5',
  'claude-3-5-haiku-latest': 'claude-haiku-5-5',
  'claude-3-5-haiku-20241022': 'claude-haiku-5-5',
  // OpenRouter ids that no longer exist
  'google/gemini-2.5-flash': 'google/gemini-3.5-flash-lite',
  'anthropic/claude-sonnet-4': 'anthropic/claude-sonnet-5.5',
  'openai/gpt-4o-mini': 'openai/gpt-6-luna',
};

export function migrateModelId(model: string): string {
  const trimmed = model.trim();
  return RETIRED_MODELS[trimmed] ?? trimmed;
}


export function createDefaultAIConfig(): AIProviderConfig {
  const envProvider = (process.env.EXPO_PUBLIC_AI_PROVIDER as AIProviderId | undefined) ?? 'gemini';
  const envKey = process.env.EXPO_PUBLIC_AI_API_KEY ?? '';
  const envModel = process.env.EXPO_PUBLIC_AI_MODEL ?? DEFAULT_MODELS[envProvider] ?? DEFAULT_MODELS.gemini;
  const envCustomUrl = process.env.EXPO_PUBLIC_CUSTOM_AGENT_URL ?? '';

  return {
    provider: envProvider,
    apiKey: envKey,
    model: envModel,
    customBaseUrl: envCustomUrl,
    customHeadersJson: '',
    // Enable demo mode out of the box when no API key is preconfigured so users can try immediately
    demoMode: !envKey && !envCustomUrl,
  };
}

export async function loadAIConfig(): Promise<AIProviderConfig> {
  const fallback = createDefaultAIConfig();
  try {
    let raw: string | null = null;
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        raw = window.localStorage.getItem(AI_CONFIG_KEY);
      }
    } else {
      raw = await SecureStore.getItemAsync(AI_CONFIG_KEY);
    }

    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AIProviderConfig>;
    const merged = { ...fallback, ...parsed };
    merged.model = migrateModelId(merged.model || DEFAULT_MODELS[merged.provider] || '');
    return merged;
  } catch {
    return fallback;
  }
}

export async function saveAIConfig(config: AIProviderConfig): Promise<void> {
  const serialized = JSON.stringify(config);
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(AI_CONFIG_KEY, serialized);
    }
    return;
  }
  await SecureStore.setItemAsync(AI_CONFIG_KEY, serialized);
}

export async function clearAIConfig(): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(AI_CONFIG_KEY);
    }
    return;
  }
  await SecureStore.deleteItemAsync(AI_CONFIG_KEY);
}
