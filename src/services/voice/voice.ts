import { Platform } from 'react-native';
import * as Speech from 'expo-speech';
import { TravelPersona } from '../../types';
import { cleanTextForSpeech } from '../../utils/travelChat';

/** Per-persona voice character (pitch/rate) so each travel mate sounds distinct. */
const PERSONA_VOICE: Record<string, { pitch: number; rate: number }> = {
  pro_j: { pitch: 1.0, rate: 1.05 },
  deal_hunter: { pitch: 0.95, rate: 1.1 },
  local_hana: { pitch: 1.25, rate: 0.98 },
  chill_p: { pitch: 1.05, rate: 0.92 },
  photo_director: { pitch: 1.15, rate: 1.0 },
};

export function speakAsPersona(
  text: string,
  persona: TravelPersona,
  callbacks: { onStart?: () => void; onDone?: () => void } = {}
): void {
  const clean = cleanTextForSpeech(text);
  if (!clean) {
    callbacks.onDone?.();
    return;
  }
  const voice = PERSONA_VOICE[persona.id] ?? { pitch: 1.0, rate: 1.0 };
  Speech.stop();
  Speech.speak(clean, {
    language: 'ko-KR',
    pitch: voice.pitch,
    rate: voice.rate,
    onStart: callbacks.onStart,
    onDone: callbacks.onDone,
    onStopped: callbacks.onDone,
    onError: () => callbacks.onDone?.(),
  });
}

export function stopSpeaking(): void {
  Speech.stop();
}

/**
 * iOS Safari only lets a page speak after a user gesture. Call this inside a tap
 * handler so a reply that arrives later can be read aloud automatically.
 */
export function unlockWebSpeech(): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const synth = (window as unknown as { speechSynthesis?: SpeechSynthesis }).speechSynthesis;
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return;
  try {
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    synth.speak(u);
  } catch {
    // ignore
  }
}

// ---------- Speech-to-text (web Speech API) ----------

interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type RecognitionCtor = new () => RecognitionLike;

function getRecognitionCtor(): RecognitionCtor | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isSpeechInputSupported(): boolean {
  return getRecognitionCtor() !== null;
}

/**
 * Starts listening in Korean. Calls onText with the running transcript and onEnd when
 * the browser stops (silence, error or stop()). Returns a stop function.
 */
export function startListening(handlers: {
  onText: (text: string) => void;
  onEnd: (error?: string) => void;
}): () => void {
  const Ctor = getRecognitionCtor();
  if (!Ctor) {
    handlers.onEnd('unsupported');
    return () => undefined;
  }
  const rec = new Ctor();
  rec.lang = 'ko-KR';
  rec.interimResults = true;
  rec.continuous = false;
  let errorCode: string | undefined;
  rec.onresult = (e) => {
    let text = '';
    for (let i = 0; i < e.results.length; i++) {
      text += e.results[i][0]?.transcript ?? '';
    }
    handlers.onText(text.trim());
  };
  rec.onerror = (e) => {
    errorCode = e.error ?? 'error';
  };
  rec.onend = () => handlers.onEnd(errorCode);
  try {
    rec.start();
  } catch {
    handlers.onEnd('start-failed');
  }
  return () => {
    try {
      rec.stop();
    } catch {
      // ignore
    }
  };
}

export function describeSpeechInputError(code: string): string {
  if (code === 'not-allowed' || code === 'service-not-allowed') {
    return '마이크 권한이 막혀 있어요. 브라우저 설정에서 마이크를 허용하거나, 키보드의 🎤 받아쓰기를 써주세요.';
  }
  if (code === 'no-speech') return '목소리가 안 들렸어요. 다시 눌러서 말해주세요.';
  if (code === 'unsupported') {
    return '이 브라우저는 음성 입력을 지원하지 않아요. 키보드의 🎤 받아쓰기 버튼을 써주세요.';
  }
  return '음성 인식이 중간에 끊겼어요. 키보드의 🎤 받아쓰기도 쓸 수 있어요.';
}
