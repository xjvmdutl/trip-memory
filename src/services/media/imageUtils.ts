import { Platform } from 'react-native';
import { File } from 'expo-file-system';

export async function readUriAsBase64(uri: string): Promise<{
  base64: string;
  mimeType: string;
  sizeBytes: number;
}> {
  if (uri.startsWith('data:')) {
    const [header, data] = uri.split(',');
    const mimeMatch = header.match(/data:([^;]+)/);
    const mimeType = mimeMatch?.[1] ?? 'image/jpeg';
    const raw = data ?? '';
    return {
      base64: raw,
      mimeType,
      sizeBytes: Math.floor((raw.length * 3) / 4),
    };
  }

  if (Platform.OS === 'web') {
    const res = await fetch(uri);
    const blob = await res.blob();
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const str = typeof reader.result === 'string' ? reader.result : '';
        resolve(str.includes(',') ? str.split(',')[1] : str);
      };
      reader.onerror = () => reject(new Error('이미지를 읽지 못했습니다.'));
      reader.readAsDataURL(blob);
    });
    return {
      base64,
      mimeType: blob.type || 'image/jpeg',
      sizeBytes: blob.size,
    };
  }

  const file = new File(uri);
  const base64 = await file.base64();
  const ext = uri.split('.').pop()?.toLowerCase();
  const mimeType =
    ext === 'png'
      ? 'image/png'
      : ext === 'webp'
        ? 'image/webp'
        : 'image/jpeg';

  return {
    base64,
    mimeType,
    sizeBytes: file.size ?? Math.floor((base64.length * 3) / 4),
  };
}
