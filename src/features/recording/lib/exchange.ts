import type { Performance } from '../../../shared/types';
import type { AnyTake } from '../model/anyTake';
import { validatePerformance, validateAnyTake } from './validate';

export function parsePerformance(text: string): Performance {
  if (text.length > 8_000_000) throw new Error('演出文件超过 8 MB');
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw new Error('无法读取演出文件'); }
  validatePerformance(value);
  return value;
}

/** 解析任意演出文件（v1 单网格或 v2 双网格合奏），并完整复算校验结构。 */
export function parseTake(text: string): AnyTake {
  if (text.length > 8_000_000) throw new Error('演出文件超过 8 MB');
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw new Error('无法读取演出文件'); }
  validateAnyTake(value);
  return value;
}

export function exportPerformance(take: Performance | AnyTake) {
  const blob = new Blob([JSON.stringify(take)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `cellular-band-${take.id}.json`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
