import type { Performance } from '../../../shared/types';
import type { AnyTake } from '../model/anyTake';
import { validateAnyTake, validatePerformance } from './validate';

const KEY_V2 = 'cellular-band-takes-v2';
const KEY_V1 = 'cellular-band-takes-v1';
const MAX_TAKES = 8;

export function saveTakes(takes: Performance[]) {
  localStorage.setItem(KEY_V1, JSON.stringify(takes.slice(0, 4)));
}

export function loadTakes(): { takes: Performance[]; error: string } {
  try {
    const raw = localStorage.getItem(KEY_V1);
    if (!raw) return { takes: [], error: '' };
    const values: unknown = JSON.parse(raw);
    if (!Array.isArray(values) || values.length > 4) throw new Error('无效存档');
    const takes: Performance[] = [];
    for (const value of values) { validatePerformance(value); takes.push(value); }
    return { takes, error: '' };
  } catch { return { takes: [], error: '本地演出档案无法读取，可重新导入下载的演出文件。' }; }
}

/** 统一存档：v2 同时保存单网格与双网格合奏；首次读取时迁移旧版 v1 档案。 */
export function saveAnyTakes(takes: AnyTake[]) {
  localStorage.setItem(KEY_V2, JSON.stringify(takes.slice(0, MAX_TAKES)));
}

export function loadAnyTakes(): { takes: AnyTake[]; error: string } {
  try {
    const raw = localStorage.getItem(KEY_V2);
    if (raw) {
      const values: unknown = JSON.parse(raw);
      if (!Array.isArray(values) || values.length > MAX_TAKES) throw new Error('无效存档');
      const takes: AnyTake[] = [];
      for (const value of values) { validateAnyTake(value); takes.push(value); }
      return { takes, error: '' };
    }
    // 迁移旧的单网格档案。
    const legacy = loadTakes();
    if (legacy.takes.length) {
      try { saveAnyTakes(legacy.takes); } catch { /* 配额不足时本次仍可用 */ }
      return { takes: legacy.takes, error: legacy.error };
    }
    return { takes: [], error: legacy.error };
  } catch {
    return { takes: [], error: '本地演出档案无法读取，可重新导入下载的演出文件。' };
  }
}
