import type { EnsembleFrame, EnsembleTake } from '../model/types';

export const ENSEMBLE_MAX_FRAMES = 512;

export function createEnsembleTake(size: number): EnsembleTake {
  return {
    version: 2,
    kind: 'ensemble',
    id: crypto.randomUUID(),
    name: `双网格合奏 ${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`,
    created: new Date().toISOString(),
    size,
    frames: [],
  };
}

export function appendEnsembleFrame(take: EnsembleTake, frame: EnsembleFrame): EnsembleTake {
  if (take.frames.length >= ENSEMBLE_MAX_FRAMES) return take;
  return { ...take, frames: [...take.frames, frame] };
}
