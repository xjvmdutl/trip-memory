import { Linking, Platform, Share } from 'react-native';
import { TravelMemoryState, TravelPersona } from '../../types';
import { buildTravelMemoryContext } from '../../utils/travelMemoryBuilder';

export type ExternalAITarget = 'chatgpt' | 'gemini' | 'claude';

export interface HandoffResult {
  copied: boolean;
  opened: boolean;
  message: string;
}

export function buildExternalPrompt(params: {
  persona: TravelPersona;
  state: TravelMemoryState;
  taskTitle: string;
  taskInstruction: string;
}): string {
  const memory = buildTravelMemoryContext(params.state);
  return [
    `[TripMemory AI 여행 메이트 요청 · ${params.taskTitle}]`,
    '',
    `### 여행 메이트 캐릭터 (${params.persona.emoji} ${params.persona.name} - ${params.persona.title})`,
    params.persona.systemPrompt,
    '',
    memory,
    '',
    '### 이번 요청',
    params.taskInstruction,
  ].join('\n');
}

async function copyToClipboardIfWeb(text: string): Promise<boolean> {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

function getTargetUrl(target: ExternalAITarget, prompt: string): string {
  const encoded = encodeURIComponent(prompt.slice(0, 1800));
  switch (target) {
    case 'chatgpt':
      return `https://chatgpt.com/?q=${encoded}`;
    case 'claude':
      return `https://claude.ai/new?q=${encoded}`;
    case 'gemini':
      return 'https://gemini.google.com/app';
  }
}

export async function launchExternalAI(
  target: ExternalAITarget,
  prompt: string
): Promise<HandoffResult> {
  const targetName =
    target === 'chatgpt' ? 'ChatGPT' : target === 'claude' ? 'Claude' : 'Gemini';

  if (Platform.OS !== 'web') {
    if (target === 'chatgpt' || target === 'claude') {
      try {
        await Linking.openURL(getTargetUrl(target, prompt));
        return {
          copied: false,
          opened: true,
          message: `${targetName}에 내 여행 스타일·일정 프롬프트를 담아 열었습니다!`,
        };
      } catch {
        // Fallback to native Share sheet
      }
    }
    try {
      await Share.share({
        title: `TripMemory → ${targetName}`,
        message: prompt,
      });
      return {
        copied: true,
        opened: true,
        message: `공유 시트가 열렸습니다! 복사 후 ${targetName}에 붙여넣기 하세요.`,
      };
    } catch {
      return {
        copied: false,
        opened: false,
        message: `${targetName} 실행을 취소했습니다.`,
      };
    }
  }

  const copied = await copyToClipboardIfWeb(prompt);
  let opened = false;
  try {
    await Linking.openURL(getTargetUrl(target, prompt));
    opened = true;
  } catch {
    opened = false;
  }

  return {
    copied,
    opened,
    message: copied
      ? `프롬프트를 복사하고 ${targetName}을(를) 열었습니다! (영수증/사진 분석은 ${targetName} 창에 첨부 후 붙여넣기)`
      : `${targetName}을(를) 열었습니다!`,
  };
}
